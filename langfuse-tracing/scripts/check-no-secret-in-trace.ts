// Pulls every stored observation (input, output, metadata) through the v2 API and fails if a secret or personal-data pattern appears.
// Also looks for the exact values of the keys in this shell's environment, and never prints them.
const base = process.env.LANGFUSE_BASE_URL!;
const auth = "Basic " + Buffer.from(`${process.env.LANGFUSE_PUBLIC_KEY}:${process.env.LANGFUSE_SECRET_KEY}`).toString("base64");
const patterns: [string, RegExp][] = [
  ["openrouter key", /sk-or-v1-[A-Za-z0-9]{8,}/],
  ["langfuse secret key", /sk-lf-[A-Za-z0-9-]{8,}/],
  ["bearer token", /Bearer\s+[A-Za-z0-9._-]{20,}/],
  ["email", /[A-Za-z0-9._%+-]+@(?!example\.com)[A-Za-z0-9.-]+\.[a-z]{2,}/i],
];
const exact = [process.env.OPENROUTER_API_KEY, process.env.LANGFUSE_SECRET_KEY].filter((v): v is string => !!v && v.length > 12);
let cursor: string | undefined, scanned = 0, observations = 0, bad = 0;
do {
  const url = `${base}/api/public/v2/observations?limit=500&fields=core,basic,io${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
  const j: any = await (await fetch(url, { headers: { Authorization: auth } })).json();
  const text = JSON.stringify(j.data ?? []);
  scanned += text.length; observations += (j.data ?? []).length;
  for (const [name, re] of patterns) if (re.test(text)) { console.error(`FOUND ${name}`); bad++; }
  if (exact.some((v) => text.includes(v))) { console.error("FOUND an exact key value from the environment"); bad++; }
  cursor = j.meta?.cursor;
} while (cursor);
console.log(`scanned ${observations} observations, ${(scanned / 1e6).toFixed(1)} MB of JSON, ${bad} problems`);
process.exit(bad ? 1 : 0);
