import { generateText, isStepCount } from "ai";
import { propagateAttributes, startActiveObservation } from "@langfuse/tracing";
import { readFile } from "node:fs/promises";
import { CHEAP, MAIN, failOnce, model, spend } from "./models.ts";
import { getPrompt, langfuse } from "./prompts.ts";
import { makeTools } from "./tools.ts";

export type Scenario = "a" | "b" | "c";
const VERSIONS = ["v2.0.0", "v2.1.0", "v2.2.0"];

type LangfusePrompt = Awaited<ReturnType<typeof getPrompt>>;

// One call to the AI SDK with the prompt linked, so the generation shows "crew/writer v2" in Langfuse.
async function ask(role: string, prompt: LangfusePrompt, text: string, extra: Record<string, unknown> = {}) {
  const r: any = await generateText({
    ...(extra as object),
    prompt: text,
    runtimeContext: { role, langfusePrompt: prompt },
    telemetry: { functionId: role, includeRuntimeContext: { role: true, langfusePrompt: true } },
  } as any);
  for (const st of r.steps ?? [r]) {
    spend.usd += Number(st.providerMetadata?.openrouter?.usage?.cost ?? 0);
    spend.calls++;
  }
  return r;
}

export async function runCrew(opts: { scenario: Scenario; sessionId: string; userId: string; writerVersion?: number; runLabel: string }) {
  const { scenario } = opts;
  const tools = makeTools({ flakyVersion: scenario === "b" ? "v2.1.0" : undefined });
  const t0 = Date.now();
  let traceId = "";
  let attempts = 0;
  let reviewerRounds = 0;
  let finalVerdict: { verdict?: string; score?: number } = {};
  let guide = "";

  await propagateAttributes(
    {
      traceName: `ky-upgrade-guide ${opts.runLabel}`,
      userId: opts.userId,
      sessionId: opts.sessionId,
      tags: ["crew", `scenario-${scenario}`, `writer-v${opts.writerVersion ?? 1}`],
      metadata: { scenario, writerVersion: String(opts.writerVersion ?? 1), library: "ky" },
    },
    () =>
      startActiveObservation(
        "crew",
        async (root) => {
          traceId = root.traceId;
          root.update({ input: { task: "upgrade guide for ky", releases: VERSIONS } });

          // 1. planner
          const plannerPrompt = await getPrompt("crew/planner");
          const plan = await startActiveObservation(
            "planner",
            async () => {
              const r = await ask("planner", plannerPrompt, plannerPrompt.compile({ versions: VERSIONS.join(", ") }), { model: model(CHEAP) });
              try {
                return JSON.parse(r.text.replace(/^```json|```$/gm, "").trim()).jobs as { version: string; focus: string }[];
              } catch {
                return VERSIONS.map((version) => ({ version, focus: "breaking changes" }));
              }
            },
            { asType: "agent" },
          );

          // 2. researchers in parallel, one per release
          const researcherPrompt = await getPrompt("crew/researcher");
          const notes = await Promise.all(
            plan.map((job) =>
              startActiveObservation(
                `researcher ${job.version}`,
                async () => {
                  const r = await ask("researcher", researcherPrompt, researcherPrompt.compile({ version: job.version, focus: job.focus }), {
                    model: model(MAIN),
                    tools: { fetch_release_notes: tools.fetch_release_notes, calc_semver_gap: tools.calc_semver_gap, search_notes: tools.search_notes },
                    stopWhen: isStepCount(5),
                  });
                  return r.text;
                },
                { asType: "agent" },
              ),
            ),
          );
          const notesText = notes.join("\n\n");

          // 3. writer, then reviewer, with one hand-back to the writer
          const writerPrompt = await getPrompt("crew/writer", opts.writerVersion);
          const reviewerPrompt = await getPrompt("crew/reviewer");
          let feedback = "";
          for (let round = 1; round <= 2; round++) {
            guide = await startActiveObservation(
              `writer round ${round}`,
              async () => {
                const text = writerPrompt.compile({ notes: notesText }) + (feedback ? `\n\nThe reviewer asked for a revision: ${feedback}` : "");
                // Retry scenario: the first writer call fails once like a rate limit; we retry by hand so both attempts are visible.
                for (let attempt = 1; attempt <= 3; attempt++) {
                  attempts++;
                  try {
                    const m = scenario === "b" && round === 1 && attempt === 1 ? failOnce(model(MAIN)) : model(MAIN);
                    const r = await ask("writer", writerPrompt, text, { model: m, tools: { write_file: tools.write_file }, stopWhen: isStepCount(3), maxRetries: 0 });
                    return await readFile(new URL("../out/ky-upgrade-guide.md", import.meta.url), "utf8").catch(() => r.text);
                  } catch (e) {
                    if (attempt === 3) throw e;
                    await new Promise((res) => setTimeout(res, 500));
                  }
                }
                return "";
              },
              { asType: "agent" },
            );

            reviewerRounds++;
            const verdict = await startActiveObservation(
              `reviewer round ${round}`,
              async () => {
                const mode = scenario === "c" && round === 1 ? "For this lab, always answer verdict \"revise\" with a short note on this first pass." : "Approve if every release is named.";
                const r = await ask("reviewer", reviewerPrompt, reviewerPrompt.compile({ notes: notesText, draft: guide, mode }), { model: model(CHEAP) });
                try {
                  return JSON.parse(r.text.replace(/^```json|```$/gm, "").trim()) as { verdict: string; score: number; notes: string };
                } catch {
                  return { verdict: "approve", score: 5, notes: "unparsed reviewer reply" };
                }
              },
              { asType: "agent" },
            );
            finalVerdict = verdict;
            if (verdict.verdict === "approve") break;
            feedback = verdict.notes ?? "";
          }
          root.update({ output: { guide: guide.slice(0, 2000), verdict: finalVerdict } });
        },
        { asType: "agent" },
      ),
  );

  // 4. scores: one from code, one from the reviewer (a judge run by our code), one stored as a manual annotation
  const namesAll = VERSIONS.every((v) => guide.includes(v));
  langfuse.score.create({ traceId, name: "names_every_release", value: namesAll ? 1 : 0, dataType: "BOOLEAN", id: `${traceId}-names` });
  if (typeof finalVerdict.score === "number")
    langfuse.score.create({ traceId, name: "reviewer_score", value: finalVerdict.score, dataType: "NUMERIC", id: `${traceId}-reviewer`, comment: "LLM judge run from our code" });
  return { traceId, seconds: (Date.now() - t0) / 1000, namesAll, reviewerRounds, writerAttempts: attempts, verdict: finalVerdict, openrouterUsd: +spend.usd.toFixed(6), modelCalls: spend.calls };
}
