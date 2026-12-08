export const MODELS = [
  { id: "meta-llama/llama-3.1-8b-instruct", label: "Llama 3.1 8B", type: "small, open-weight, no thinking", reasoning: undefined },
  { id: "anthropic/claude-haiku-5.5", label: "Claude Haiku 5.5", type: "small, hosted, thinking off", reasoning: { enabled: false } },
  { id: "anthropic/claude-sonnet-5.5", label: "Claude Sonnet 5.5", type: "frontier, hosted, thinking low (adaptive)", reasoning: { effort: "low" } },
  { id: "deepseek/deepseek-v4-flash", label: "DeepSeek V4 Flash (off)", type: "open-weight, thinking off", reasoning: { enabled: false } },
  { id: "deepseek/deepseek-v4-flash", label: "DeepSeek V4 Flash (thinking)", type: "open-weight, thinking medium", reasoning: { enabled: true, effort: "medium" } },
  { id: "openai/gpt-5.4-nano", label: "GPT-5.4 nano (thinking)", type: "small, hosted, reasoning model", reasoning: { effort: "medium" } },
];
export const CONDITIONS = ["A_lazy", "B_structured", "C_skill_on_demand", "D_all_rules_inline"];

// follow-up conditions, added after the first pass showed answer-first JSON hurting some models:
// E = B with the "reason" field first (generic tasks only); F = D with the "reason" field first (all tasks)
export const EXTRA = ["E_B_reason_first", "F_D_reason_first"];
