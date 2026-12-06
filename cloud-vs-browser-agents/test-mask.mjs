import { mask, unmask } from "./src/mask.js";
import assert from "node:assert/strict";
const raw = "Hi, this is Jane Porter. I was charged twice. My email is jane dot porter at example dot com and the card ends in four two four two. Call +44 20 7946 0958. Full card 4242 4242 4242 4242.";
const m = mask(raw);
console.log(m.masked);
assert.ok(!/jane|porter|4242|7946/i.test(m.masked), "nothing personal left");
assert.equal(unmask("Refund to {{NAME_1}} at {{EMAIL_1}}", m.vault), "Refund to Jane Porter at jane.porter@example.com");
console.log("mask tests pass:", m.found.join(","));
// Real Whisper output from run 1: the email was misheard, digits came back dotted.
import { residualRisk } from "./src/mask.js";
const asr = "Hi, this is Jane Porter. My email is jane.porteredexample.com and the card ends in 4.2.4.2. Can you refund?";
const m2 = mask(asr);
console.log(m2.masked);
assert.ok(!/porter|4242|4\.2/i.test(m2.masked), "garbled transcript still masked");
assert.deepEqual(residualRisk(m2.masked), []);
assert.deepEqual(residualRisk("write to jane.porteredexample.com"), ["domain-like token"]);
console.log("garbled-transcript tests pass");
