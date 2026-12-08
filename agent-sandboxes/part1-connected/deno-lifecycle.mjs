// NOT RUN: needs a Deno Deploy account and token in the environment (pre-release product).
import { Sandbox } from "@deno/sandbox";
await using sandbox = await Sandbox.create(); // disposed automatically at end of scope
await sandbox.sh`ls -lh /`;
