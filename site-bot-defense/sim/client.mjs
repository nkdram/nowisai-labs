// One simulated visitor. Every request goes through localFetch, which refuses anything but localhost.
import { localFetch } from "../lib/local.mjs";
import { powSolveAsync } from "../lib/guards.mjs";

export const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
export const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:144.0) Gecko/20100101 Firefox/144.0";
const BROWSER_HEADERS = { accept: "text/html,application/xhtml+xml,*/*;q=0.8", "accept-language": "en-GB,en;q=0.9" };

export class Client {
  /** @param {{base:string, truth:string, peer:string|(()=>string), ua:string, browserHeaders?:boolean, js?:boolean, xff?:()=>string}} o */
  constructor(o) { Object.assign(this, { browserHeaders: false, js: false, ...o }); this.jar = {}; this.log = []; this.powMs = 0; }
  peerNow() { return typeof this.peer === "function" ? this.peer() : this.peer; }
  headers(extra = {}, peer) {
    const h = { "user-agent": this.ua, "x-lab-truth": this.truth, "x-lab-peer": peer, ...(this.browserHeaders ? BROWSER_HEADERS : {}), ...extra };
    if (this.xff) h["x-forwarded-for"] = this.xff();
    const ck = Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join("; ");
    if (ck) h.cookie = ck;
    return h;
  }
  async req(method, path, body, retry = true) {
    const peer = this.peerNow();
    const init = { method, headers: this.headers(body ? { "content-type": "application/json" } : {}, peer) };
    if (body) init.body = JSON.stringify(body);
    let r = await localFetch(this.base + path, init);
    if (r.status === 0) r = await localFetch(this.base + path, init); // one retry on a dropped connection, like a browser
    const sc = r.headers.get("set-cookie");
    if (sc) { const [kv] = sc.split(";"); const [k, v] = kv.split("="); this.jar[k] = v; }
    this.log.push({ method, path, status: r.status, ms: r.ms });
    // a browser runs the page's proof-of-work script; a client without JavaScript cannot
    if (r.status === 401 && r.body.includes("pow-required") && this.js && retry) {
      const t0 = performance.now();
      let c;
      try { c = JSON.parse((await localFetch(this.base + "/pow/challenge", { headers: this.headers({}, peer) })).body); } catch { return r; }
      const { nonce } = await powSolveAsync(c);
      const v = await localFetch(this.base + "/pow/verify", { method: "POST", headers: this.headers({ "content-type": "application/json" }, peer), body: JSON.stringify({ c, nonce }) });
      const sc2 = v.headers.get("set-cookie");
      if (sc2) { const [kv] = sc2.split(";"); const [k, val] = kv.split("="); this.jar[k] = val; }
      this.powMs += performance.now() - t0;
      return this.req(method, path, body, false);
    }
    return r;
  }
  get(p) { return this.req("GET", p); }
  post(p, b) { return this.req("POST", p, b); }
  /** Load an HTML page like a browser: the page, then its beacon script if JavaScript runs. */
  async view(p) {
    const r = await this.get(p);
    if (this.js && r.status === 200 && r.body.includes("/beacon")) await this.post("/beacon", { js: 1 });
    return r;
  }
}
export const tokenFrom = (html) => html.match(/name="token" value="([^"]+)"/)?.[1];
