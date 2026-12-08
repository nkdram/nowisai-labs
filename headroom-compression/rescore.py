"""Re-score stored answers with the final checkers and print one summary (Q2 was fixed after the first runs:
the old check accepted '5' inside 'since 5 Dec')."""
import glob, json, re
from workload import QUESTIONS
groups = {}
for f in sorted(glob.glob("out/answers*_run*.json")) + sorted(glob.glob("out/truncate_*.json")) + sorted(glob.glob("out/lingua_*_*.json")):
    d = json.load(open(f))
    model = "gpt-4o-mini" if f.endswith(("_run1.json", "_run2.json")) and "gpt41" not in f else None
    if "gpt41" in f or "gpt-4.1" in f: model = "gpt-4.1-mini"
    elif model is None: model = "gpt-4o-mini"
    if isinstance(d, dict) and "rows" not in d: continue
    rows = d["rows"] if isinstance(d, dict) else d
    for r in rows:
        cond = r.get("cond") or ("truncate" if "truncate" in f else "lingua2")
        ok = QUESTIONS[r["q"]][1](r["answer"]) if r["q"] == 2 else r["ok"]
        groups.setdefault((model, cond), []).append((r["q"], ok))
for (m, c), v in sorted(groups.items()):
    n = len(v) // 7
    per = {q: sum(1 for qq, o in v if qq == q and o) for q in range(7)}
    print(f"{m:13} {c:9} correct {sum(o for _, o in v)}/{len(v)}  per-question hits (of {n}): {per}")
