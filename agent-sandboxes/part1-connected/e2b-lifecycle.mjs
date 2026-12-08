// NOT RUN: needs an E2B account and E2B_API_KEY in the environment.
import { Sandbox } from "e2b";

const sandbox = await Sandbox.create(); // base template
const r = await sandbox.commands.run('echo "hello from E2B"');
console.log(r.stdout);
await sandbox.kill();
// Verified from docs.e2b.dev/sandbox/persistence (2026-12-08): await sandbox.pause(); const again = await sandbox.connect();
