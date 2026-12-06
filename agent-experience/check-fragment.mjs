// Can a landing page read the text fragment (#:~:text=...) that an assistant or search page links to?
import { createServer } from "node:http";
import { chromium } from "playwright-core";

const server = createServer((_, res) =>
  res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><h1>Security your IT team will sign off</h1><p>SAML SSO and SCIM.</p>"),
).listen(5198);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage();
await page.goto("http://127.0.0.1:5198/?utm_source=chatgpt.com#:~:text=Security%20your%20IT%20team");
const r = await page.evaluate(() => ({
  href: location.href,
  hash: location.hash,
  fragmentDirective: typeof document.fragmentDirective,
  navEntryName: performance.getEntriesByType("navigation")[0]?.name,
}));
console.log(JSON.stringify(r, null, 2));
await browser.close();
server.close();
