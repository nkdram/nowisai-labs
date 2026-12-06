"""Runs mem0 OSS (in-process: local Qdrant, local MiniLM embeddings, LLM via OpenRouter) on the
same LoCoMo conversation and question set. Writes retrieved memories per question to ../results/mem0-retrieval.json.
The Node bench then answers and judges them with the same answer model as every other approach."""
import json, os, sys, time, re, statistics, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
os.environ.setdefault("MEM0_TELEMETRY", "False")

def load_key():
    if os.environ.get("OPENROUTER_API_KEY"):
        return
    path = os.environ.get("NIA_KEYFILE", ".env.local")
    for line in open(path, encoding="utf8"):
        if re.match(r"\s*OPENROUTER_API_KEY\s*=", line):
            os.environ["OPENROUTER_API_KEY"] = line.split("=", 1)[1].strip().strip("\"'")
            return
    sys.exit("OPENROUTER_API_KEY not found")

load_key()
from mem0 import Memory  # noqa: E402

MODEL = os.environ.get("EXTRACT_MODEL", "google/gemini-2.5-flash-lite")
PRICE = {"google/gemini-2.5-flash-lite": (0.10, 0.40)}  # USD per 1M tokens (OpenRouter list price, 2026-12-05)
qs = json.loads((ROOT / "results" / "questions.json").read_text(encoding="utf8"))
conv = json.loads((ROOT / "results" / "conversation.json").read_text(encoding="utf8"))

config = {
    "llm": {"provider": "openai", "config": {"model": MODEL, "temperature": 0}},
    "embedder": {"provider": os.environ.get("MEM0_EMBEDDER", "fastembed"), "config": {"model": "sentence-transformers/all-MiniLM-L6-v2"}},
    "vector_store": {"provider": "qdrant", "config": {"collection_name": "locomo", "path": str(ROOT / ".mem0" / "qdrant"), "embedding_model_dims": 384, "on_disk": False}},
    "history_db_path": str(ROOT / ".mem0" / "history.db"),
}
m = Memory.from_config(config)

usage = {"calls": 0, "prompt": 0, "completion": 0}
orig = m.llm.client.chat.completions.create
def counted(*a, **kw):
    r = orig(*a, **kw)
    usage["calls"] += 1
    if getattr(r, "usage", None):
        usage["prompt"] += r.usage.prompt_tokens or 0
        usage["completion"] += r.usage.completion_tokens or 0
    return r
m.llm.client.chat.completions.create = counted

USER = conv["sampleId"]

SEARCH_ONLY = os.environ.get("SEARCH_ONLY") == "1"  # re-time search on the stored memories without re-ingesting
prev = json.loads((ROOT / "results" / "mem0-retrieval.json").read_text(encoding="utf8")) if SEARCH_ONLY else None
t0 = time.perf_counter()
BATCH = 10
for s in ([] if SEARCH_ONLY else conv["sessions"]):
    turns = s["turns"]
    for i in range(0, len(turns), BATCH):
        msgs = [{"role": "user", "content": f"[{s['date']}] {t['speaker']}: {t['text']}"} for t in turns[i:i + BATCH]]
        m.add(msgs, user_id=USER, metadata={"session": s["n"], "date": s["date"]})
    print(f"session {s['n']} added", flush=True)
ingest_ms = prev["ingestMs"] if SEARCH_ONLY else (time.perf_counter() - t0) * 1000
if SEARCH_ONLY: usage.update(prev["ingestUsage"])
m.search("warm up", filters={"user_id": USER}, top_k=10)  # load spaCy/embedder before timing
all_mem = m.get_all(filters={"user_id": USER}, top_k=5000)
count = len(all_mem.get("results", all_mem)) if isinstance(all_mem, dict) else len(all_mem)

out = []
for q in qs:
    t = time.perf_counter()
    r = m.search(q["question"], filters={"user_id": USER}, top_k=10)
    ms = (time.perf_counter() - t) * 1000
    res = r.get("results", r) if isinstance(r, dict) else r
    out.append({"id": q["id"], "retrievalMs": ms, "memories": [x["memory"] for x in res]})

pin, pout = PRICE.get(MODEL, (0, 0))
cost = usage["prompt"] / 1e6 * pin + usage["completion"] / 1e6 * pout
(ROOT / "results" / "mem0-retrieval.json").write_text(json.dumps({
    "version": __import__("importlib.metadata").metadata.version("mem0ai"),
    "model": MODEL, "ingestMs": ingest_ms, "memories": count, "ingestUsage": usage, "ingestCostUsd": cost,
    "searchMsMedian": statistics.median([o["retrievalMs"] for o in out]), "results": out}, indent=1), encoding="utf8")
print("mem0 done", {"memories": count, "ingest_s": round(ingest_ms / 1000, 1), "calls": usage["calls"], "cost": round(cost, 4)})
