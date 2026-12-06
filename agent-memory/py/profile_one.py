import cProfile, pstats, io, os, re, json, pathlib, time
os.environ.setdefault("MEM0_TELEMETRY", "False")
ROOT = pathlib.Path(__file__).resolve().parent.parent
for line in open(os.environ.get("NIA_KEYFILE", ".env.local"), encoding="utf8"):
    if re.match(r"\s*OPENROUTER_API_KEY\s*=", line): os.environ["OPENROUTER_API_KEY"] = line.split("=", 1)[1].strip().strip("\"'")
from mem0 import Memory
m = Memory.from_config({
    "llm": {"provider": "openai", "config": {"model": "google/gemini-2.5-flash-lite"}},
    "embedder": {"provider": "huggingface", "config": {"model": "sentence-transformers/all-MiniLM-L6-v2"}},
    "vector_store": {"provider": "qdrant", "config": {"collection_name": "locomo", "path": str(ROOT / ".mem0" / "qdrant"), "embedding_model_dims": 384, "on_disk": False}},
    "history_db_path": str(ROOT / ".mem0" / "history.db")})
m.search("warm up", filters={"user_id": "conv-26"}, top_k=10)
pr = cProfile.Profile(); pr.enable()
for q in ["Where did Oliver hide his bone once?", "When did Melanie make a plate in pottery class?", "What books has Melanie read?"]:
    m.search(q, filters={"user_id": "conv-26"}, top_k=10)
pr.disable(); s = io.StringIO(); pstats.Stats(pr, stream=s).sort_stats("cumulative").print_stats(25); print(s.getvalue()[:6000])
