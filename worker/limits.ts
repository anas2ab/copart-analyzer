import type { ConfigValue } from "../src/config";

const chosen = <T>(value: T, source = "Chosen for this tool"): ConfigValue<T> => ({
  value,
  source,
  checkedOn: "2026-12-28",
  status: "placeholder",
});

export const reviewModel = chosen("claude-sonnet-5-6", "https://platform.claude.com/docs/en/about-claude/pricing");
export const reviewsPerDay = chosen(10);
export const reviewsPerMonth = chosen(120);
export const reviewsPerVisitorPerDay = chosen(3);
/** Includes the model's thinking, which is billed as output. */
export const maxReplyTokens = chosen(8000);
export const maxObservations = chosen(40);
