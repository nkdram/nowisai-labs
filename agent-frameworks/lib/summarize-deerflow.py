"""Summarizes a `deerflow --json` StreamEvents log: tool calls, model turns, token usage."""
import json, sys, collections
tools, ai_turns, usage, errors, final = collections.Counter(), set(), None, [], None
seen_calls = set()
for line in open(sys.argv[1], encoding="utf-8", errors="replace"):
    i = line.find("{")
    if i < 0: continue
    try: e = json.loads(line[i:])
    except Exception: continue
    d = e.get("data") or {}
    if e.get("type") == "messages-tuple" and d.get("type") == "ai":
        ai_turns.add(d.get("id"))
        for c in d.get("tool_calls") or []:
            if c["id"] not in seen_calls: seen_calls.add(c["id"]); tools[c["name"]] += 1
    if e.get("type") == "messages-tuple" and d.get("type") == "tool" and str(d.get("content","")).startswith("Error"):
        errors.append(d.get("name"))
    if e.get("type") == "values":
        for m in d.get("messages", []):
            um = m.get("usage_metadata")
            if um: pass
    if e.get("type") == "end": usage = d.get("usage")
    if e.get("type") == "error": final = d.get("message", "")[:120]
# sum usage_metadata over unique AI messages in the last values snapshot
last = None
for line in open(sys.argv[1], encoding="utf-8", errors="replace"):
    i = line.find("{")
    if i >= 0 and '"type": "values"' in line[:30]:
        last = line[i:]
tin = tout = 0; n = 0
if last:
    for m in json.loads(last)["data"]["messages"]:
        um = m.get("usage_metadata")
        if um: tin += um.get("input_tokens", 0); tout += um.get("output_tokens", 0); n += 1
print(json.dumps({"model_turns": len(ai_turns), "tool_calls": dict(tools), "tool_errors": collections.Counter(errors), "usage_end": usage, "tokens_from_messages": {"calls": n, "input": tin, "output": tout}, "error": final}, indent=1, default=str))
