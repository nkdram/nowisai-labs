"""Proxy mode: the client sends the RAW transcript to a local `headroom proxy`,
which compresses it and forwards to OpenRouter; the proxy also handles headroom_retrieve itself.

Env: OPENROUTER_API_KEY (runtime only). Usage: python proxy_run.py [--model M] [--mode cache|token]
"""
import argparse, json, os, subprocess, sys, time
import urllib.request
from openai import OpenAI
from workload import build_payloads, build_messages, QUESTIONS

ap = argparse.ArgumentParser()
ap.add_argument("--model", default="openai/gpt-4o-mini")
ap.add_argument("--mode", default="cache")
ap.add_argument("--external", action="store_true", help="use an already running proxy")
ap.add_argument("--loop", action="store_true", help="feed tool results one turn at a time, like a real agent loop")
ap.add_argument("--port", type=int, default=8787)
args = ap.parse_args()
key = os.environ.get("OPENROUTER_API_KEY") or sys.exit("OPENROUTER_API_KEY not set")

env = dict(os.environ, HEADROOM_TELEMETRY="off", HEADROOM_BEACON="off", DO_NOT_TRACK="1", PYTHONUNBUFFERED="1")
proc = None if args.external else subprocess.Popen([sys.executable, "-m", "headroom.cli", "proxy", "--port", str(args.port), "--mode", args.mode,
                         "--openai-api-url", "https://openrouter.ai/api"],
                        env=env, stdout=open("out/proxy_server.log", "w"), stderr=subprocess.STDOUT)
try:
    for _ in range(150):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{args.port}/livez", timeout=2); break
        except Exception:
            time.sleep(2)
    else:
        sys.exit("proxy did not start")
    client = OpenAI(base_url=f"http://127.0.0.1:{args.port}/v1", api_key=key, timeout=300)
    p = build_payloads(); rows = []; tot = 0
    for qi, (q, check) in enumerate(QUESTIONS):
        msgs = build_messages(p, q)
        t = time.time()
        if args.loop:
            full = msgs; msgs = full[:2]; hop_tokens = 0
            for i in range(2, 8, 2):
                msgs = msgs + full[i:i + 2]   # assistant tool call + the new (large) tool result
                h = client.chat.completions.create(model=args.model, messages=msgs, temperature=0, max_tokens=20)
                hop_tokens += h.usage.prompt_tokens
                msgs = msgs + [{"role": "assistant", "content": "Noted."}]
            msgs = msgs + [full[-1]]
        r = client.chat.completions.create(model=args.model, messages=msgs, temperature=0, max_tokens=200)
        ans = r.choices[0].message.content or ""
        ok = bool(check(ans)); tot += r.usage.prompt_tokens
        rows.append({"q": qi, "ok": ok, "prompt_tokens": r.usage.prompt_tokens, "secs": round(time.time() - t, 1), "answer": ans.strip()[:140]})
        print(qi, ok, r.usage.prompt_tokens, round(time.time() - t, 1), "|", ans.strip()[:80].replace("\n", " "), flush=True)
    print("correct", sum(r["ok"] for r in rows), "/", len(rows), "prompt tokens", tot)
    try:
        print(urllib.request.urlopen(f"http://127.0.0.1:{args.port}/stats", timeout=5).read()[:1500].decode())
    except Exception as e:
        print("stats unavailable", e)
    json.dump(rows, open(f"out/proxy_{args.mode}{'_loop' if args.loop else ''}.json", "w"), indent=1)
finally:
    if proc: proc.terminate()
