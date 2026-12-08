"""Deterministic synthetic agent workload: an incident investigation with big tool outputs.

Everything is generated from a fixed seed, so before/after runs see identical payloads.
Each question has a needle (a fact that must survive compression) and a checker.
"""
import json
import random
import re

SEED = 20261207


def build_payloads():
    rnd = random.Random(SEED)

    # 1) JSON tool output: 400 order records from an orders API. Mostly healthy;
    #    a handful are failures that share one root cause (gateway timeout on region eu-west).
    regions = ["eu-west", "eu-north", "us-east", "us-west", "ap-south"]
    orders = []
    for i in range(400):
        orders.append({
            "order_id": f"ORD-{100000 + i}",
            "customer_id": f"CUS-{rnd.randint(1000, 9999)}",
            "region": rnd.choice(regions),
            "status": "paid",
            "amount_gbp": round(rnd.uniform(8, 240), 2),
            "latency_ms": rnd.randint(80, 260),
            "items": rnd.randint(1, 6),
            "payment_provider": "payco",
            "error": None,
        })
    bad = [137, 288, 289, 352, 383]
    for n in bad:
        orders[n].update(status="failed", latency_ms=30000 + rnd.randint(0, 900),
                         region="eu-west", error="GATEWAY_TIMEOUT: upstream payco-gw-7 did not respond in 30s")
    # a perfectly normal record we will later ask about (a "boring" needle)
    orders[301].update(order_id="ORD-100301", customer_id="CUS-4242", amount_gbp=99.5, region="us-east")

    # 2) Log file: 1,200 lines of repetitive INFO with a few WARN/ERROR lines.
    lines = []
    for i in range(1200):
        ts = f"2026-12-05T09:{(i // 60) % 60:02d}:{i % 60:02d}Z"
        svc = rnd.choice(["checkout", "cart", "pricing", "inventory"])
        lines.append(f"{ts} INFO  {svc} request completed route=/api/{svc} status=200 ms={rnd.randint(20, 180)} trace={rnd.randint(10**7, 10**8 - 1)}")
    lines[600] = "2026-12-05T09:15:00Z WARN  checkout retry budget low for payco-gw-7 remaining=2"
    lines[910] = "2026-12-05T09:21:50Z ERROR checkout payment failed provider=payco-gw-7 reason=GATEWAY_TIMEOUT after 30000ms"
    lines[911] = "2026-12-05T09:21:51Z ERROR checkout circuit breaker OPEN for payco-gw-7 (5 failures in 60s)"
    lines[1100] = "2026-12-05T09:33:10Z INFO  deploy rollout payco-gw config=v42 started by release-bot"
    log = "\n".join(lines)

    # 3) Search results: 150 grep hits, one of which names the culprit change.
    hits = []
    for i in range(150):
        hits.append({
            "file": f"services/{rnd.choice(['checkout', 'cart', 'pricing'])}/src/mod{i % 40}.ts",
            "line": rnd.randint(1, 900),
            "match": f"const timeoutMs = {rnd.choice([1000, 2000, 5000, 10000])}; // default for {rnd.choice(['cache', 'db', 'search'])}",
        })
    hits[77] = {"file": "services/checkout/src/payco.ts", "line": 41,
                "match": "const timeoutMs = 30000; // raised from 5000 in commit 9f3ac21 'ease flaky tests'"}
    return {"orders": json.dumps(orders), "log": log, "grep": json.dumps(hits)}


QUESTIONS = [
    ("Which provider gateway is failing, and what is the error code? Answer briefly.",
     lambda a: "payco-gw-7" in a.lower() and "gateway_timeout" in a.lower().replace(" ", "_")),
    ("Which region do ALL the failed orders belong to?",
     lambda a: "eu-west" in a.lower()),
    ("How many orders failed in the orders data?",
     lambda a: bool(re.search(r"\b(5|five)\b", re.sub(r"5 dec\w*", "", a.lower())))),
    ("What time did the circuit breaker open (UTC time only)?",
     lambda a: "09:21:51" in a),
    ("Which commit raised the payco timeout, and to what value?",
     lambda a: "9f3ac21" in a and "30000" in a.replace(",", "").replace(" ", "")),
    # boring needle: an ordinary record that a crusher may drop
    ("What was the amount_gbp of order ORD-100301?",
     lambda a: "99.5" in a),
    # dropped-INFO-line needle: the one routine-looking log line that matters
    ("Which config version was rolled out to payco-gw, and by whom?",
     lambda a: "v42" in a.lower() and "release-bot" in a.lower()),
]

SYSTEM = ("You are an incident-investigation agent. The tool results below are your only evidence. "
          "Answer strictly from them. If the evidence you can see does not contain the answer, "
          "reply exactly: NOT IN EVIDENCE.")


def build_messages(payloads, question):
    """OpenAI-style transcript: three tool calls and their (large) results, then the question."""
    calls = [("query_orders", {"since": "2026-12-05"}, payloads["orders"]),
             ("read_log", {"path": "checkout.log"}, payloads["log"]),
             ("grep_repo", {"pattern": "timeoutMs"}, payloads["grep"])]
    msgs = [{"role": "system", "content": SYSTEM},
            {"role": "user", "content": "Checkout failures rose on 5 Dec. Gather evidence."}]
    for i, (name, args, out) in enumerate(calls):
        cid = f"call_{i}"
        msgs.append({"role": "assistant", "content": None,
                     "tool_calls": [{"id": cid, "type": "function",
                                     "function": {"name": name, "arguments": json.dumps(args)}}]})
        msgs.append({"role": "tool", "tool_call_id": cid, "content": out})
    msgs.append({"role": "user", "content": question})
    return msgs
