import { greet } from "./service.mjs";
// Calls greet, which calls fetchUser.
console.log(greet(Number(process.argv[2] ?? 1)));
