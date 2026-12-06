// A plain Playwright loop with an AI SDK model choosing the next action.
// Every step is a span: navigate / observe / decide (a generation) / act / verify, with the screenshot attached.
import { chromium } from "playwright";
import { generateText } from "ai";
import { LangfuseMedia } from "@langfuse/core";
import { startActiveObservation, propagateAttributes } from "@langfuse/tracing";
import { CHEAP, MAIN, model } from "../src/models.ts";

const SITE = "https://demo.playwright.dev/todomvc/"; // public demo app made for automation practice
const GOAL = "Add three todo items: buy milk, buy eggs, buy tea. Mark 'buy eggs' as done. Then report how many items are left.";
const MAX_STEPS = 10;

type Action = { action: "fill_and_enter" | "check" | "done"; name?: string; item?: string; text?: string; answer?: string };

const shot = async (page: import("playwright").Page) =>
  new LangfuseMedia({ source: "bytes", contentType: "image/png", contentBytes: new Uint8Array(await page.screenshot()) });

export async function runBrowserAgent(opts: { sessionId?: string; standalone?: boolean } = {}) {
  const standalone = opts.standalone ?? true; // false: run inside the active parent span so the spans join its trace
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
  page.setDefaultTimeout(4000);
  let traceId = "", steps = 0, answer = "", failed = 0;
  const history: string[] = [];

  const wrap = <T>(fn: () => T) => (standalone ? propagateAttributes({ traceName: "browser-agent todomvc", userId: "demo-user-01", sessionId: opts.sessionId ?? "lab-session-03", tags: ["browser-agent"] }, fn) : fn());
  await wrap(() =>
    startActiveObservation("browser-agent", async (root) => {
      traceId = root.traceId;
      root.update({ input: { goal: GOAL, site: SITE } });

      await startActiveObservation("navigate", async (s) => {
        await page.goto(SITE);
        const m = await shot(page);
        s.update({ input: { url: SITE }, output: { title: await page.title(), screenshot: m }, metadata: { viewport: "1000x640" } });
      }, { asType: "tool" });

      for (let i = 1; i <= MAX_STEPS; i++) {
        steps = i;
        // observe: the accessibility tree as text, which is what the model reads
        const snapshot = await startActiveObservation(`observe ${i}`, async (s) => {
          const text = await page.locator("body").ariaSnapshot();
          s.update({ input: { url: page.url() }, output: { snapshot: text.slice(0, 4000) }, metadata: { step: i, snapshotChars: text.length } });
          return text;
        }, { asType: "span" });

        // decide: one model call, traced as a generation by the AI SDK integration
        const decision = await startActiveObservation(`decide ${i}`, async () => {
          const r = await generateText({
            model: model(i % 2 ? MAIN : MAIN),
            prompt: `Goal: ${GOAL}\nDone so far: ${history.join("; ") || "nothing"}\nPage (accessibility tree):\n${snapshot.slice(0, 3000)}\n\nChoose the next single action. Reply with JSON only, one of:\n{"action":"fill_and_enter","name":"<textbox accessible name>","text":"<text>"}\n{"action":"check","item":"<the text of the todo item to tick>"}\n{"action":"done","answer":"<short answer to the goal>"}`,
            telemetry: { functionId: "browser-decide" },
          });
          try { return JSON.parse(r.text.replace(/^```json|```$/gm, "").trim()) as Action; } catch { return { action: "done", answer: "unparsed" } as Action; }
        }, { asType: "span" });

        if (decision.action === "done") { answer = decision.answer ?? ""; break; }

        // act, then screenshot. A bad locator becomes an error span with the screenshot of the page at that moment.
        try {
          await startActiveObservation(`act ${i}: ${decision.action}`, async (s) => {
            s.update({ input: decision, metadata: { step: i, url: page.url() } });
            const name = decision.name ?? decision.item ?? "";
            try {
              if (decision.action === "fill_and_enter") {
                const box = page.getByRole("textbox", { name });
                await box.fill(decision.text ?? "");
                await box.press("Enter");
              } else {
                await page.getByRole("listitem").filter({ hasText: decision.item ?? "" }).getByRole("checkbox").check();
              }
              history.push(`${decision.action} ${decision.text ?? decision.item ?? decision.name}`);
              const m = await shot(page);
              s.update({ output: { ok: true, screenshot: m } });
            } catch (e) {
              const m = await shot(page);
              s.update({ output: { ok: false, screenshot: m }, level: "ERROR", statusMessage: String((e as Error).message).split("\n")[0] });
              failed++;
              history.push(`FAILED ${decision.action} ${name}`);
            }
          }, { asType: "tool" });
        } catch { /* already recorded on the span */ }
      }

      await startActiveObservation("verify", async (s) => {
        const left = (await page.locator(".todo-count").innerText().catch(() => "")).trim();
        const m = await shot(page);
        s.update({ input: { expected: "2 items left" }, output: { observed: left, screenshot: m } });
        root.update({ output: { answer, left } });
      }, { asType: "span" });
    }, { asType: "agent" }),
  );
  await browser.close();
  return { traceId, steps, failed, answer };
}
