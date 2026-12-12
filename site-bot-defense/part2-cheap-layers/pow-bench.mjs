// Part 2: what a proof-of-work challenge costs, in Node (a bot's server) and in Chrome (a reader), at several difficulties.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { powChallenge, powSolve, powVerify } from "../lib/guards.mjs";

const BITS = [12, 14, 16, 18, 20];
const N = 15;
const med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
const out = { date: new Date().toISOString(), n: N, node: {}, chrome: {} };
for (const bits of BITS) {
  const ms = [], hashes = [];
  for (let i = 0; i < N; i++) { const c = powChallenge(bits); const t = performance.now(); const s = powSolve(c); ms.push(performance.now() - t); hashes.push(s.hashes); }
  out.node[bits] = { medianMs: +med(ms).toFixed(1), maxMs: +Math.max(...ms).toFixed(1), medianHashes: med(hashes) };
}
const PORT = 5321;
const srv = spawn(process.execPath, ["site/server.mjs"], { env: { ...process.env, PORT: String(PORT), LOG: "runs/tmp/pow.jsonl" }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => srv.stdout.once("data", r));
const b = await chromium.launch({ channel: "chrome", headless: true });
out.chromeVersion = b.version();
// A plain synchronous SHA-256 in JavaScript, the way a page solves it in a worker without awaiting Web Crypto per hash.
const SYNC_SHA = `(() => { const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]); const W = new Uint32Array(64);
  return (bytes) => { const l = bytes.length, n = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(n); m.set(bytes); m[l] = 0x80; const bits = l * 8; m[n - 4] = bits >>> 24; m[n - 3] = bits >>> 16; m[n - 2] = bits >>> 8; m[n - 1] = bits;
    let a0 = 0x6a09e667, b0 = 0xbb67ae85, c0 = 0x3c6ef372, d0 = 0xa54ff53a, e0 = 0x510e527f, f0 = 0x9b05688c, g0 = 0x1f83d9ab, h0 = 0x5be0cd19;
    for (let o = 0; o < n; o += 64) { for (let i = 0; i < 16; i++) W[i] = (m[o + i * 4] << 24) | (m[o + i * 4 + 1] << 16) | (m[o + i * 4 + 2] << 8) | m[o + i * 4 + 3];
      for (let i = 16; i < 64; i++) { const x = W[i - 15], y = W[i - 2]; W[i] = (W[i - 16] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + W[i - 7] + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0; }
      let a = a0, b = b0, c = c0, d = d0, e = e0, f = f0, g = g0, h = h0;
      for (let i = 0; i < 64; i++) { const t1 = (h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0; const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0; h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0; }
      a0 = (a0 + a) | 0; b0 = (b0 + b) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0; e0 = (e0 + e) | 0; f0 = (f0 + f) | 0; g0 = (g0 + g) | 0; h0 = (h0 + h) | 0; }
    return [a0, b0, c0, d0, e0, f0, g0, h0]; }; })()`;
for (const throttle of [1, 4]) {
  const ctx = await b.newContext(); const page = await ctx.newPage();
  await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: throttle });
  await page.goto(`http://127.0.0.1:${PORT}/robots.txt`); // any page on the origin: a secure context for Web Crypto
  for (const bits of BITS) {
    if (throttle === 4 && bits > 16) continue;
    const ms = [];
    for (let i = 0; i < (bits >= 18 ? 5 : throttle === 4 && bits >= 16 ? 7 : N); i++) {
      const c = powChallenge(bits);
      ms.push(await page.evaluate(async ({ salt, bits }) => {
        const enc = new TextEncoder(); const t = performance.now();
        for (let i = 0; ; i++) {
          const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`${salt}:${i.toString(36)}`)));
          let z = 0; for (const byte of d) { if (byte === 0) { z += 8; continue; } z += Math.clz32(byte) - 24; break; }
          if (z >= bits) return performance.now() - t;
        }
      }, c));
    }
    // the same challenge with a synchronous SHA-256 (results must match Node's verifier)
    const js = [];
    for (let i = 0; i < N; i++) {
      const c = powChallenge(bits);
      const r = await page.evaluate(({ salt, bits, src }) => {
        const sha = (0, eval)(src); const enc = new TextEncoder(); const t = performance.now();
        for (let i = 0; ; i++) { const h = sha(enc.encode(`${salt}:${i.toString(36)}`)); let z = 0; for (const w of h) { if (w === 0) { z += 32; continue; } z += Math.clz32(w); break; } if (z >= bits) return { ms: performance.now() - t, nonce: i.toString(36) }; }
      }, { ...c, src: SYNC_SHA });
      if (!powVerify(c, r.nonce)) throw new Error("sync SHA-256 disagrees with the server");
      js.push(r.ms);
    }
    (out.chrome[`x${throttle}`] ??= {})[bits] = { webCryptoMedianMs: +med(ms).toFixed(0), webCryptoMaxMs: +Math.max(...ms).toFixed(0), webCryptoRuns: ms.length, syncJsMedianMs: +med(js).toFixed(0), syncJsMaxMs: +Math.max(...js).toFixed(0), syncJsRuns: js.length };
    console.log("chrome", throttle, bits, out.chrome[`x${throttle}`][bits]);
  }
  await ctx.close();
}
await b.close(); srv.kill();
writeFileSync("results/part2-pow.json", JSON.stringify(out, null, 1));
console.log(out.node);
