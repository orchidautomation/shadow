import {
  AIStreamChunk,
  StreamChunk,
  ToolResultSchemas,
  ValidationErrorResult,
  getModelProvider,
  ModelType,
  isMCPTool,
} from "@repo/types";
import { ToolValidator } from "../validation/tool-validator";

export class ChunkHandlers {
  private toolValidator = new ToolValidator();

  handleTextDelta(
    chunk: AIStreamChunk & { type: "text-delta" }
  ): StreamChunk | null {
    const text =
      "text" in chunk && typeof chunk.text === "string"
        ? chunk.text
        :
          "delta" in chunk && typeof chunk.delta === "string"
          ? chunk.delta
          : (chunk as { textDelta?: string }).textDelta;

    if (text) {
      return {
        type: "content",
        content: text,
      };
    }
    return null;
  }

  handleToolCall(
    chunk: AIStreamChunk & { type: "tool-call" },
    toolCallMap: Map<string, string>
  ): StreamChunk[] {
    const chunks: StreamChunk[] = [];

    // Emit the tool call
    chunks.push({
      type: "tool-call",
      toolCall: {
        id: chunk.toolCallId,
        name: chunk.toolName,
        input: chunk.input,
      },
    });

    if (
      chunk.toolName in ToolResultSchemas ||
      isMCPTool(chunk.toolName)
    ) {
      // Valid tool (native or MCP) - store in map for result processing
      toolCallMap.set(chunk.toolCallId, chunk.toolName);
      if (isMCPTool(chunk.toolName)) {
        console.log(
          `✅ [MCP_STREAMING] Registered MCP tool call ID: ${chunk.toolCallId} for ${chunk.toolName}`
        );
      }
    } else {
      // Invalid tool - emit immediate error tool-result
      const availableTools = Object.keys(ToolResultSchemas).join(", ");
      const errorMessage = `Unknown tool: ${chunk.toolName}. Available tools are: ${availableTools}`;
      const suggestedFix = `Please use one of the available tools: ${availableTools}`;

      console.warn(`[LLM] Invalid tool call: ${chunk.toolName}`);

      const errorResult: ValidationErrorResult = {
        success: false,
        error: errorMessage,
        suggestedFix,
        originalResult: undefined,
        validationDetails: {
          expectedType: "Known tool name",
          receivedType: `Unknown tool: ${chunk.toolName}`,
          fieldPath: "toolName",
        },
      };

      // Emit immediate error tool-result
      chunks.push({
        type: "tool-result",
        toolResult: {
          id: chunk.toolCallId,
          output: errorResult,
          isValid: false,
        },
      });
    }

    return chunks;
  }

  /**
   * Handle tool-input-start chunks
   */
  handleToolInputStart(
    chunk: AIStreamChunk & { type: "tool-input-start" },
    toolCallMap: Map<string, string>
  ): StreamChunk[] {
    const chunks: StreamChunk[] = [];

    // Emit the tool call start
    chunks.push({
      type: "tool-call-start",
      toolCallStart: {
        id: chunk.id,
        name: chunk.toolName,
      },
    });

    if (
      chunk.toolName in ToolResultSchemas ||
      isMCPTool(chunk.toolName)
    ) {
      toolCallMap.set(chunk.id, chunk.toolName);
      if (isMCPTool(chunk.toolName)) {
        console.log(
          `✅ [MCP_STREAMING_START] Registered MCP streaming tool ID: ${chunk.id} for ${chunk.toolName}`
        );
      }
    } else {
      console.warn(
        `[LLM] Invalid tool call streaming start: ${chunk.toolName}`
      );
    }

    return chunks;
  }

  /**
   * Handle tool-input-delta chunks
   */
  handleToolInputDelta(
    chunk: AIStreamChunk & { type: "tool-input-delta" },
    toolCallMap: Map<string, string>
  ): StreamChunk[] {
    const chunks: StreamChunk[] = [];

    // Emit the tool call delta
    chunks.push({
      type: "tool-call-delta",
      toolCallDelta: {
        id: chunk.id,
        name: toolCallMap.get(chunk.id) || "unknown",
        argsTextDelta:
          "delta" in chunk && typeof chunk.delta === "string"
            ? chunk.delta
            : (chunk as { argsTextDelta?: string }).argsTextDelta || "",
      },
    });

    return chunks;
  }

  /**
   * Handle tool-result chunks
   */
  handleToolResult(
    chunk: AIStreamChunk & { type: "tool-result" },
    toolCallMap: Map<string, string>
  ): StreamChunk | null {
    const toolName = toolCallMap.get(chunk.toolCallId);

    if (!toolName) {
      console.warn({ availableIds: Array.from(toolCallMap.keys()) });
      return null;
    }

    // Validate tool execution results (not parameters - those are handled by AI SDK repair)
    // This catches: malformed tool outputs, implementation bugs, external service failures
    const validation = this.toolValidator.validateToolResult(
      toolName,
      chunk.output
    );

    if (validation.isValid) {
      // Valid result - emit normal tool-result
      return {
        type: "tool-result",
        toolResult: {
          id: chunk.toolCallId,
          output: validation.validatedResult,
          isValid: true,
        },
      };
    } else {
      // Invalid result - emit tool-result with validation error
      console.warn(`[CHUNK_DEBUG] Tool validation failed for ${toolName}:`, {
        error: validation.errorDetails?.error,
        suggestedFix: validation.errorDetails?.suggestedFix,
        shouldEmitError: validation.shouldEmitError,
      });

      return {
        type: "tool-result",
        toolResult: {
          id: chunk.toolCallId,
          output: validation.validatedResult,
          isValid: false,
        },
      };
    }
  }

  handleToolError(chunk: AIStreamChunk & { type: "tool-error" }): StreamChunk {
    const errorResult: ValidationErrorResult = {
      success: false,
      error:
        chunk.error instanceof Error
          ? chunk.error.message
          : typeof chunk.error === "string"
          ? chunk.error
          : "Tool execution failed",
      suggestedFix: "Review the tool input and retry the call.",
      originalResult: chunk.error,
    };

    return {
      type: "tool-result",
      toolResult: {
        id: chunk.toolCallId,
        output: errorResult,
        isValid: false,
      },
    };
  }

  /**
   * Handle finish chunks
   */
  handleFinish(
    chunk: AIStreamChunk & { type: "finish" },
    model: ModelType
  ): StreamChunk[] {
    const chunks: StreamChunk[] = [];

    // Emit final usage and completion
    const usage =
      "totalUsage" in chunk && chunk.totalUsage
        ? chunk.totalUsage
        : (chunk as { usage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number } }).usage;

    if (usage) {
      const promptTokens = usage.inputTokens ?? 0;
      const completionTokens = usage.outputTokens ?? 0;
      const totalTokens = usage.totalTokens ?? promptTokens + completionTokens;

      chunks.push({
        type: "usage",
        usage: {
          promptTokens,
          completionTokens,
          totalTokens,
          // Include cache metadata for Anthropic models if available
          // Note: Cache metadata will be available in future AI SDK versions
          // For now, we'll log when cache control is enabled for debugging
          ...(getModelProvider(model) === "anthropic" && {
            cacheCreationInputTokens: undefined, // Will be populated by future SDK versions
            cacheReadInputTokens: undefined, // Will be populated by future SDK versions
          }),
        },
      });
    }

    chunks.push({
      type: "complete",
      finishReason: chunk.finishReason,
    });

    return chunks;
  }

  handleFinishStep(
    chunk: AIStreamChunk & { type: "finish-step" }
  ): StreamChunk | null {
    if (!chunk.usage) {
      return null;
    }

    const promptTokens = chunk.usage.inputTokens ?? 0;
    const completionTokens = chunk.usage.outputTokens ?? 0;
    const totalTokens = chunk.usage.totalTokens ?? promptTokens + completionTokens;

    return {
      type: "usage",
      usage: {
        promptTokens,
        completionTokens,
        totalTokens,
      },
    };
  }

  handleError(chunk: AIStreamChunk & { type: "error" }): StreamChunk {
    return {
      type: "error",
      error:
        chunk.error instanceof Error
          ? chunk.error.message
          : "Unknown error occurred",
      finishReason: "error",
    };
  }

  handleReasoning(
    chunk: AIStreamChunk & { type: "reasoning-delta" }
  ): StreamChunk | null {
    const text =
      "text" in chunk && typeof chunk.text === "string"
        ? chunk.text
        : (chunk as { textDelta?: string }).textDelta;

    if (text) {
      return {
        type: "reasoning",
        reasoning: text,
      };
    }
    return null;
  }

}
