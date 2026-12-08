// NOT RUN: needs a Daytona account and DAYTONA_API_KEY. Shape taken from the Daytona docs landing page on 2026-12-07;
// the docs showed `daytona.v0.create` there, older posts show `daytona.create`. Check the SDK reference first.
import { Daytona } from "@daytona/sdk";
const daytona = new Daytona();
const sandbox = await daytona.v0.create({ language: "typescript" });
const out = await sandbox.process.codeRun('console.log("hello from Daytona")');
console.log(out.result);
