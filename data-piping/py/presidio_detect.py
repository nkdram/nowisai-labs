"""Runs Microsoft Presidio (analyzer, spaCy en_core_web_sm) over the same tickets, in-process, no Docker.
Writes data/presidio-findings.json: per ticket the spans Presidio found, plus timing."""
import json, time, pathlib, statistics, importlib.metadata as md
from presidio_analyzer import AnalyzerEngine
from presidio_analyzer.nlp_engine import NlpEngineProvider

ROOT = pathlib.Path(__file__).resolve().parent.parent
provider = NlpEngineProvider(nlp_configuration={"nlp_engine_name": "spacy", "models": [{"lang_code": "en", "model_name": "en_core_web_sm"}]})
t = time.perf_counter()
analyzer = AnalyzerEngine(nlp_engine=provider.create_engine(), supported_languages=["en"])
load_ms = (time.perf_counter() - t) * 1000
ENTITIES = ["PERSON", "EMAIL_ADDRESS", "PHONE_NUMBER", "CREDIT_CARD", "IBAN_CODE", "DATE_TIME"]
MAP = {"EMAIL_ADDRESS": "EMAIL", "PHONE_NUMBER": "PHONE", "CREDIT_CARD": "CARD", "IBAN_CODE": "IBAN", "DATE_TIME": "DOB", "PERSON": "PERSON"}
tickets = json.loads((ROOT / "data" / "tickets.json").read_text(encoding="utf8"))
out, times = {}, []
for tk in tickets:
    full = tk["text"] + "\n\nAgent reply: " + tk["reply"]
    s = time.perf_counter()
    res = analyzer.analyze(text=full, entities=ENTITIES, language="en", score_threshold=0.4)
    times.append((time.perf_counter() - s) * 1000)
    out[tk["id"]] = [{"type": MAP[r.entity_type], "start": r.start, "end": r.end, "value": full[r.start:r.end], "score": round(r.score, 2)} for r in res]
(ROOT / "data" / "presidio-findings.json").write_text(json.dumps({
    "version": md.version("presidio-analyzer"), "spacyModel": "en_core_web_sm " + md.version("en_core_web_sm"),
    "loadMs": load_ms, "msPerTicketMedian": statistics.median(times), "findings": out}, indent=1), encoding="utf8")
print("presidio", md.version("presidio-analyzer"), "median ms/ticket", round(statistics.median(times), 2))
