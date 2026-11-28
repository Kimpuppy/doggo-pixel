// Token budgets of the tools' answers and how they are counted.

/** Offline token count for the output budgets: 2.5 characters a token, a little high for these texts (a model's tokenizer gives about 2.77). */
export const tokens = (text: string) => Math.ceil(text.length / 2.5);
export const LOOK_TEXT_BUDGET = 300;
export const CHECK_BUDGET = 1000;

/**
 * Tool schema tokens: each tool's {name, description, inputSchema} JSON at 2.77 characters a token. Limits: all tools
 * (dgpx_generate included) SCHEMA_BUDGET, one tool TOOL_SCHEMA_BUDGET, average per tool TOOL_SCHEMA_MEAN [low, high].
 */
export const SCHEMA_CHARS_A_TOKEN = 2.77;
export const SCHEMA_BUDGET = 3500;
export const TOOL_SCHEMA_BUDGET = 500;
export const TOOL_SCHEMA_MEAN: [number, number] = [150, 300];
export const schemaTokens = (tools: { name: string; description?: string; inputSchema: unknown }[]) =>
  Math.ceil(tools.reduce((n, t) => n + JSON.stringify({ name: t.name, description: t.description ?? "", inputSchema: t.inputSchema }).length, 0) / SCHEMA_CHARS_A_TOKEN);
