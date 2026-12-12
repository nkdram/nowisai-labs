// The judge rubric, identical to ../agent-memory/src/judge.mjs.
import { chatTools } from './llm.mjs';
export const JUDGE_MODEL = process.env.JUDGE_MODEL || 'openai/gpt-4.1-mini';
export const RUBRIC = `You grade an answer about a chat history against a gold answer.
Score 2 = correct: same meaning as the gold (dates may be phrased differently but must point to the same day/week/month/year; lists must contain the main items).
Score 1 = partly correct: some of the gold, or right but vague, or extra wrong items alongside right ones.
Score 0 = wrong, or "I don't know" when the gold has an answer.
If the gold says NOT ANSWERABLE: score 2 if the answer says it does not know or that the premise is wrong; score 0 if it gives the trap answer or any confident claim.
Return JSON {"score":0|1|2,"why":"<10 words"}.`;


export async function judgeOne(r) {
  const res = await chatTools(JUDGE_MODEL, [{ role: 'system', content: RUBRIC }, { role: 'user', content: `QUESTION: ${r.question}\nGOLD: ${r.gold}\nANSWER: ${r.answer}` }], { json: true, maxTokens: 60 });
  try { return JSON.parse(res.message.content.match(/\{[\s\S]*\}/)[0]); } catch { return { score: 0, why: 'unparsable judge output' }; }
}
