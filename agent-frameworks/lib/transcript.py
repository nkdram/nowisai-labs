"""Condenses a run log into a short, faithful transcript for screenshots.
usage: transcript.py deerflow|opencode <log> > out.txt"""
import json, sys
kind, path = sys.argv[1], sys.argv[2]
def short(s, n=90):
    s = " ".join(str(s).split()); return s if len(s) <= n else s[:n-1] + "…"
lines = open(path, encoding="utf-8", errors="replace").read().splitlines()
if kind == "deerflow":
    seen, buf = set(), []
    print("$ deerflow --json \"The task folder is /mnt/work … Run it, then write its exact output to result.md …\"")
    for l in lines:
        i = l.find("{")
        if i < 0:
            if l.startswith("Error") or l.startswith("[with-key]"): print(l)
            continue
        try: e = json.loads(l[i:])
        except Exception: continue
        d = e.get("data") or {}
        if e["type"] == "messages-tuple" and d.get("type") == "ai":
            if d.get("content"): buf.append(d["content"])
            for c in d.get("tool_calls") or []:
                if c["id"] in seen: continue
                seen.add(c["id"])
                if buf: print("  model: " + short("".join(buf), 110)); buf = []
                a = c.get("args", {}); arg = a.get("path") or a.get("filepaths") or a.get("command") or ""
                print(f"→ {c['name']}({short(arg, 70)})")
        elif e["type"] == "messages-tuple" and d.get("type") == "tool":
            print(f"  ← {d.get('name')}: {short(d.get('content',''), 100)}")
        elif e["type"] == "end":
            if buf: print("  model: " + short("".join(buf), 300)); buf = []
            print(f"[end] usage {d.get('usage')}")
        elif e["type"] == "error":
            print("[error] " + short(d.get("message",""), 120))
elif kind == "opencode":
    print("$ opencode run --standalone --auto --format json \"Create a Python script named top_words.py …\"")
    for l in lines:
        if not l.startswith("{"):
            if l.startswith("[with-key]"): print(l)
            continue
        e = json.loads(l); p = e.get("part", {})
        if e["type"] == "tool_use":
            st = p.get("state", {}); inp = st.get("input", {})
            arg = inp.get("command") or inp.get("path") or ""
            print(f"→ {p.get('tool')}({short(arg, 70)})  {st.get('status')}")
            if p.get("tool") == "shell": print("  ← " + short(st.get("output", ""), 100))
        elif e["type"] == "step_finish":
            t = p.get("tokens", {}); print(f"  step done: in {t.get('input')} out {t.get('output')} cache {t.get('cache',{}).get('read')}  ${p.get('cost',0):.6f}")
        elif e["type"] == "text":
            print("  model: " + short(p.get("text", ""), 200))
