"""Alternatives on the same transcript and questions: head/tail truncation and LLMLingua-2.

Usage: python baselines.py truncate|lingua [--budget 15000] [--model M] [--offline-only]
Both compress each tool result independently to roughly the same total token budget Headroom produced (~15k).
Env: OPENROUTER_API_KEY (runtime only).
"""
import argparse, json, os, sys, time
import tiktoken
from workload import build_payloads, build_messages, QUESTIONS

ENC = tiktoken.get_encoding("o200k_base")
ap = argparse.ArgumentParser()
ap.add_argument("method", choices=["truncate", "lingua"])
ap.add_argument("--budget", type=int, default=15000, help="total tool-result tokens to keep")
ap.add_argument("--model", default="openai/gpt-4o-mini")
ap.add_argument("--reps", type=int, default=2)
ap.add_argument("--offline-only", action="store_true")
args = ap.parse_args()

p = build_payloads()
sizes = {k: len(ENC.encode(v)) for k, v in p.items()}
total = sum(sizes.values())
# share the budget in proportion to size, like a fair truncation would
share = {k: max(200, int(args.budget * sizes[k] / total)) for k in p}

def truncate(text, n):
    toks = ENC.encode(text)
    if len(toks) <= n:
        return text
    h = n // 2
    return ENC.decode(toks[:h]) + "\n[... truncated ...]\n" + ENC.decode(toks[-(n - h):])

t0 = time.perf_counter()
if args.method == "truncate":
    out = {k: truncate(v, share[k]) for k, v in p.items()}
else:
    from llmlingua import PromptCompressor
    pc = PromptCompressor(model_name=
                          "microsoft/llmlingua-2-bert-base-multilingual-cased-meetingbank",
                          use_llmlingua2=True, device_map="cpu")
    out = {}
    for k, v in p.items():
        r = pc.compress_prompt(v, target_token=share[k], force_tokens=["\n"], drop_consecutive=True)
        out[k] = r["compressed_prompt"]
print("compress secs", round(time.perf_counter() - t0, 1))
after = {k: len(ENC.encode(v)) for k, v in out.items()}
print("tokens before", sizes, "after", after, "total", total, "->", sum(after.values()))
needles = {"ERROR line": "09:21:51" in out["log"], "deploy line (v42)": "release-bot" in out["log"],
           "ORD-100301 row": "ORD-100301" in out["orders"], "5 GATEWAY_TIMEOUT rows": out["orders"].count("GATEWAY_TIMEOUT"),
           "culprit commit": "9f3ac21" in out["grep"]}
print("needles kept", needles)
os.makedirs("out", exist_ok=True)
json.dump({"before": sizes, "after": after, "needles": needles}, open(f"out/{args.method}_offline.json", "w"), indent=1)
if args.offline_only:
    sys.exit()

from openai import OpenAI
client = OpenAI(base_url="https://openrouter.ai/api/v1", api_key=os.environ["OPENROUTER_API_KEY"])
rows = []; tot = 0
for rep in range(args.reps):
    for qi, (q, check) in enumerate(QUESTIONS):
        msgs = build_messages(out, q)
        r = client.chat.completions.create(model=args.model, messages=msgs, temperature=0, max_tokens=200)
        a = r.choices[0].message.content or ""
        rows.append({"rep": rep, "q": qi, "ok": bool(check(a)), "prompt_tokens": r.usage.prompt_tokens, "answer": a.strip()[:140]})
        tot += r.usage.prompt_tokens
        print(rep, qi, bool(check(a)), r.usage.prompt_tokens, "|", a.strip()[:80].replace("\n", " "), flush=True)
for rep in range(args.reps):
    print("run", rep + 1, "correct", sum(r["ok"] for r in rows if r["rep"] == rep), "/", len(QUESTIONS))
print("total prompt tokens", tot)
json.dump(rows, open(f"out/{args.method}_{args.model.replace('/', '_')}.json", "w"), indent=1)
