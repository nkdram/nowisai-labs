import test from "node:test";
import assert from "node:assert/strict";
import { shout } from "../src/text.js";

test("shout upper-cases", () => assert.equal(shout("hi"), "HI"));
