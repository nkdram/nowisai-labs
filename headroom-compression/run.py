"""Before/after Headroom on the synthetic incident workload.

Usage:  python run.py [--reps N] [--model M] [--offline-only]
Env:    OPENROUTER_API_KEY (read at runtime; never printed or stored)
"""
import argparse, json, os, sys, time
import tiktoken
from headroom import compress
from workload import build_payloads, build_messages, QUESTIONS

ENC = tiktoken.get_encoding("o200k_base")


def count(messages):
    n = 0
    for m in messages:
        c = m.get("content")
        if isinstance(c, str):
            n += len(ENC.encode(c))
        for tc in m.get("tool_calls") or []:
            n += len(ENC.encode(json.dumps(tc["function"])))
    return n


def tool_tokens(messages):
    return [len(ENC.encode(m["content"])) for m in messages if m["role"] == "tool"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--reps", type=int, default=1)
    ap.add_argument("--model", default="openai/gpt-4o-mini")
    ap.add_argument("--tag", default="")
    ap.add_argument("--offline-only", action="store_true")
    args = ap.parse_args()

    payloads = build_payloads()
    base = build_messages(payloads, QUESTIONS[0][0])
    t0 = time.perf_counter()
    res = compress(base, model="gpt-4o")
    dt = (time.perf_counter() - t0) * 1000
    comp = res.messages
    report = {
        "headroom_attrs": [a for a in dir(res) if not a.startswith("_")],
        "before_tokens": count(base), "after_tokens": count(comp),
        "tool_tokens_before": tool_tokens(base), "tool_tokens_after": tool_tokens(comp),
        "compress_ms": round(dt, 1),
        "tokens_saved_reported": getattr(res, "tokens_saved", None),
    }
    print(json.dumps(report, indent=2))
    os.makedirs("out", exist_ok=True)
    with open("out/compressed_tools.json", "w") as f:
        json.dump([m["content"] for m in comp if m["role"] == "tool"], f, indent=1)
    if args.offline_only:
        return

    key = os.environ.get("OPENROUTER_API_KEY")
    if not key:
        sys.exit("OPENROUTER_API_KEY not set")
    from openai import OpenAI
    client = OpenAI(base_url="https://openrouter.ai/api/v1", api_key=key)
    rows, usage_tot = [], {"base": [0, 0], "hr": [0, 0]}
    from headroom.cache.compression_store import get_compression_store
    store = get_compression_store()
    RETRIEVE_TOOL = [{"type": "function", "function": {
        "name": "headroom_retrieve",
        "description": "Retrieve the full original content for a compression marker hash.",
        "parameters": {"type": "object", "properties": {"hash": {"type": "string"}}, "required": ["hash"]}}}]
    usage_tot["hr_ccr"] = [0, 0]
    retrievals = []
    for label, tool_msgs in (("base", base), ("hr", comp), ("hr_ccr", comp)):
        for qi, (q, check) in enumerate(QUESTIONS):
            for rep in range(args.reps):
                msgs = tool_msgs[:-1] + [{"role": "user", "content": q}]
                kw = {"tools": RETRIEVE_TOOL} if label == "hr_ccr" else {}
                pt = ct = 0
                for _hop in range(4):
                    r = client.chat.completions.create(model=args.model, messages=msgs,
                                                       temperature=0, max_tokens=200, **kw)
                    pt += r.usage.prompt_tokens; ct += r.usage.completion_tokens
                    m = r.choices[0].message
                    if not m.tool_calls:
                        break
                    msgs.append({"role": "assistant", "content": m.content,
                                 "tool_calls": [{"id": t.id, "type": "function", "function": {
                                     "name": t.function.name, "arguments": t.function.arguments}} for t in m.tool_calls]})
                    for t in m.tool_calls:
                        h = json.loads(t.function.arguments).get("hash", "")
                        e = store.retrieve(h)
                        retrievals.append({"q": qi, "hash": h, "found": bool(e)})
                        msgs.append({"role": "tool", "tool_call_id": t.id,
                                     "content": e.original_content if e else "NOT FOUND"})
                ans = m.content or ""
                ok = bool(check(ans))
                usage_tot[label][0] += pt; usage_tot[label][1] += ct
                class u: prompt_tokens = pt
                rows.append({"cond": label, "q": qi, "ok": ok, "prompt_tokens": u.prompt_tokens,
                             "answer": ans.strip()[:160]})
                print(label, qi, ok, u.prompt_tokens, "|", ans.strip()[:90].replace("\n", " "))
    with open(f"out/answers{args.tag}.json", "w") as f:
        json.dump({"model": args.model, "usage": usage_tot, "retrievals": retrievals, "rows": rows}, f, indent=1)
    for lab in ("base", "hr", "hr_ccr"):
        rr = [r for r in rows if r["cond"] == lab]
        print(lab, "correct", sum(r["ok"] for r in rr), "/", len(rr), "prompt tokens total", usage_tot[lab][0])


if __name__ == "__main__":
    main()
