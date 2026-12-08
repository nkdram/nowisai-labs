// NOT RUN: needs a Vercel account (OIDC token via `vercel link` + `vercel env pull`, or an access token in env).
// create -> run -> stream -> snapshot -> restore -> destroy, using only calls shown in Vercel's docs (checked 2026-12-07).
import { Sandbox } from "@vercel/sandbox";

const sandbox = await Sandbox.create({ timeout: 5 * 60 * 1000 }); // default is 5 minutes
const hello = await sandbox.runCommand("echo", ["hello from a microVM"]);
console.log(await hello.stdout());

// install once, checkpoint, reuse
await sandbox.runCommand("npm", ["install", "zod"]);
const snapshot = await sandbox.snapshot(); // NOTE: snapshotting stops the running sandbox
console.log("snapshot", snapshot.snapshotId);

const warm = await Sandbox.create({ source: { type: "snapshot", snapshotId: snapshot.snapshotId } });
console.log(await (await warm.runCommand("ls", ["node_modules"])).stdout());
await warm.stop(); // stop to end CPU and memory charges
await snapshot.delete(); // snapshots keep costing storage until deleted or expired
