import type { TextStreamPart, ToolSet } from "ai";

// Re-export the AI SDK text stream union so downstream consumers can rely on the
// canonical chunk structure introduced in AI SDK v5.
export type AIStreamChunk = TextStreamPart<ToolSet>;
