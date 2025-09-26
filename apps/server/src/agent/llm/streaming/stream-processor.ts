import {
  AIStreamChunk,
  Message,
  ModelType,
  StreamChunk,
  getModelProvider,
  toModelMessage,
  ApiKeys,
  AvailableModels,
} from "@repo/types";
import {
  ModelMessage,
  streamText,
  generateText,
  NoSuchToolError,
  InvalidToolInputError,
  ToolSet,
  stepCountIs,
  ProviderMetadata,
} from "ai";
import type { LanguageModelV2ToolCall } from "@ai-sdk/provider";
import { createTools } from "../../tools";
import { ModelProvider } from "../models/model-provider";
import { ChunkHandlers } from "./chunk-handlers";
import { braintrustService } from "../observability/braintrust-service";

const MAX_STEPS = 100;

export class StreamProcessor {
  private modelProvider = new ModelProvider();
  private chunkHandlers = new ChunkHandlers();

  async *createMessageStream(
    systemPrompt: string,
    messages: Message[],
    model: ModelType,
    userApiKeys: ApiKeys,
    enableTools: boolean = true,
    taskId: string,
    workspacePath?: string,
    abortSignal?: AbortSignal,
    preCreatedTools?: ToolSet
  ): AsyncGenerator<StreamChunk> {
    try {
      const modelInstance = this.modelProvider.getModel(model, userApiKeys);

      // Convert our messages to AI SDK ModelMessage format
      const modelMessages: ModelMessage[] = messages.map(toModelMessage);

      // Use pre-created tools if provided, otherwise create tools with task context if taskId is provided
      const tools =
        preCreatedTools || (await createTools(taskId, workspacePath));

      const modelProvider = getModelProvider(model);
      const isAnthropicModel = modelProvider === "anthropic";
      const isGPT5Family =
        model === AvailableModels.GPT_5 || model === AvailableModels.GPT_5_MINI;

      let finalMessages: ModelMessage[];
      if (isAnthropicModel) {
        const systemMessages = modelMessages.filter(
          (msg) => msg.role === "system"
        );
        const nonSystemMessages = modelMessages.filter(
          (msg) => msg.role !== "system"
        );

        finalMessages = [
          {
            role: "system",
            content: systemPrompt,
            providerOptions: {
              anthropic: { cacheControl: { type: "ephemeral" } },
            },
          } as ModelMessage,
          ...systemMessages,
          ...nonSystemMessages,
        ];
      } else {
        finalMessages = modelMessages;
      }

      const reasoningProviderOptions: ProviderMetadata = {
        anthropic: {
          thinking: {
            type: "enabled",
            budgetTokens: 12000,
          },
        },
        ...(isGPT5Family
          ? {
              openai: {
                reasoningEffort: "medium",
              },
            }
          : {}),
      };

      const streamConfig = {
        model: modelInstance,
        ...(isAnthropicModel ? {} : { system: systemPrompt }),
        messages: finalMessages,
        temperature: isGPT5Family ? 1 : 0.7,
        stopWhen: stepCountIs(MAX_STEPS),
        providerOptions: reasoningProviderOptions,
        ...(isAnthropicModel && {
          headers: {
            "anthropic-beta": "interleaved-thinking-2025-05-14",
          },
        }),
        ...(enableTools && tools && { tools }),
        ...(abortSignal && { abortSignal }),
        experimental_telemetry: braintrustService.getOperationTelemetry(
          "chat-stream",
          {
            taskId,
            modelProvider,
            model,
            enableTools,
            messageCount: finalMessages.length,
            maxSteps: MAX_STEPS,
            temperature: isGPT5Family ? 1 : 0.7,
            hasWorkspace: !!workspacePath,
            hasTools: enableTools && !!tools,
            isAnthropicModel,
          }
        ),
        ...(enableTools &&
          tools && {
            experimental_repairToolCall: async ({
              system,
              messages,
              toolCall,
              tools,
              error,
            }: {
              system: string | undefined;
              messages: ModelMessage[];
              toolCall: LanguageModelV2ToolCall;
              tools: ToolSet;
              error: NoSuchToolError | InvalidToolInputError;
            }): Promise<LanguageModelV2ToolCall | null> => {
              // Log error details for debugging
              console.log(
                `[REPAIR_DEBUG] Tool call repair triggered for ${toolCall.toolName}:`,
                {
                  errorType: error.constructor.name,
                  errorMessage: error.message,
                  isInvalidArgs: error instanceof InvalidToolInputError,
                  isNoSuchTool: error instanceof NoSuchToolError,
                  originalInput: toolCall.input,
                  toolCallId: toolCall.toolCallId,
                }
              );

              // Only handle parameter validation errors, let other errors fail normally
              if (!(error instanceof InvalidToolInputError)) {
                console.log(
                  `[REPAIR_DEBUG] Skipping repair - error type: ${error.constructor.name}`
                );
                return null;
              }

              try {
                console.log(
                  `[REPAIR_DEBUG] Attempting repair for ${toolCall.toolName} with error: ${error.message}`
                );

                // Re-ask the model with error context
                const repairResult = await generateText({
                  model: modelInstance,
                  system: system || systemPrompt,
                  messages: [
                    ...messages,
                    {
                      role: "assistant" as const,
                      content: `I attempted to call the tool ${toolCall.toolName} with input: ${JSON.stringify(toolCall.input)}`,
                    },
                    {
                      role: "user" as const,
                      content: `Error: ${error.message}\n\nPlease retry this tool call with the correct parameters.`,
                    },
                  ],
                  tools,
                  experimental_telemetry:
                    braintrustService.getOperationTelemetry("tool-repair", {
                      taskId,
                      toolName: toolCall.toolName,
                      errorType: error.constructor.name,
                      originalInput: toolCall.input,
                      modelProvider,
                    }),
                });

                console.log(`[REPAIR_DEBUG] Repair result:`, {
                  toolCallsCount: repairResult.toolCalls?.length || 0,
                  toolCallNames:
                    repairResult.toolCalls?.map((tc) => tc.toolName) || [],
                  targetToolName: toolCall.toolName,
                });

                // Extract the first tool call that matches our tool name
                const repairedToolCall = repairResult.toolCalls?.find(
                  (tc) => tc.toolName === toolCall.toolName
                );

                if (repairedToolCall) {
                  console.log(
                    `[REPAIR_DEBUG] Successfully repaired ${toolCall.toolName}:`,
                    {
                      originalInput: toolCall.input,
                      repairedInput: JSON.stringify(repairedToolCall.input),
                    }
                  );

                  return {
                    type: "tool-call" as const,
                    toolCallId: toolCall.toolCallId,
                    toolName: repairedToolCall.toolName,
                    input: repairedToolCall.input,
                  };
                }

                console.log(
                  `[REPAIR_DEBUG] No matching tool call found in repair response for ${toolCall.toolName}`
                );
                return null;
              } catch (repairError) {
                console.log(`[REPAIR_DEBUG] Repair attempt failed:`, {
                  error:
                    repairError instanceof Error
                      ? repairError.message
                      : String(repairError),
                  toolName: toolCall.toolName,
                });
                return null;
              }
            },
          }),
      };

      // Log cache control usage for debugging
      if (isAnthropicModel) {
        console.log(
          `[LLM] Using Anthropic model ${model} with prompt caching enabled`
        );
      }

      // Pre-stream validation logs
      console.log("[DEBUG_STREAM] Model instance type:", typeof modelInstance);
      console.log(
        "[DEBUG_STREAM] Model instance keys:",
        Object.keys(modelInstance || {})
      );

      // Log API keys validation
      console.log("[DEBUG_STREAM] API keys present:", {
        anthropic: !!userApiKeys.anthropic,
        openai: !!userApiKeys.openai,
        anthropicLength: userApiKeys.anthropic?.length || 0,
      });

      // Log streamConfig validation
      console.log(
        "[DEBUG_STREAM] StreamConfig keys:",
        Object.keys(streamConfig)
      );
      console.log(
        "[DEBUG_STREAM] StreamConfig model:",
        streamConfig.model?.constructor?.name
      );
      console.log(
        "[DEBUG_STREAM] StreamConfig messages length:",
        streamConfig.messages?.length
      );
      console.log(
        "[DEBUG_STREAM] StreamConfig has tools:",
        !!streamConfig.tools
      );
      // Stream creation with error handling
      let result;
      try {
        result = streamText(streamConfig);

        // Handle environment difference: production returns Promise, local returns direct result
        const isPromise = result instanceof Promise;

        if (isPromise) {
          result = await result;
        }
      } catch (error) {
        console.error("[LLM_STREAM_ERROR] streamText threw error:", error);
        throw error;
      }

      const toolCallMap = new Map<string, string>(); // toolCallId -> validated toolName

      // Check if fullStream is accessible (don't rely on truthiness since it could be a getter)
      if (!result.fullStream || !(Symbol.asyncIterator in result.fullStream)) {
        console.error(
          `[LLM_STREAM_ERROR] fullStream is not accessible for task ${taskId}`
        );

        // Try textStream as fallback if fullStream isn't available
        if (result.textStream && Symbol.asyncIterator in result.textStream) {
          for await (const textPart of result.textStream) {
            yield {
              type: "content",
              content: textPart,
            };
          }
          return;
        }

        console.error(
          "[LLM_STREAM_ERROR] Neither fullStream nor textStream are available"
        );
        yield {
          type: "error",
          error:
            "Stream initialization failed - no accessible stream properties",
          finishReason: "error",
        };
        return;
      }

      for await (const chunk of result.fullStream as AsyncIterable<AIStreamChunk>) {
        switch (chunk.type) {
          case "start":
          case "start-step":
          case "text-start":
          case "text-end":
          case "tool-input-end":
          case "reasoning-start":
          case "reasoning-end":
          case "raw":
            // These events carry metadata we don't currently expose downstream.
            break;

          case "text-delta": {
            const streamChunk = this.chunkHandlers.handleTextDelta(chunk);
            if (streamChunk) {
              yield streamChunk;
            }
            break;
          }

          case "reasoning-delta": {
            const streamChunk = this.chunkHandlers.handleReasoning(
              chunk as Extract<AIStreamChunk, { type: "reasoning-delta" }>
            );
            if (streamChunk) {
              yield streamChunk;
            }
            break;
          }

          case "tool-call": {
            const streamChunks = this.chunkHandlers.handleToolCall(chunk, toolCallMap);
            for (const streamChunk of streamChunks) {
              yield streamChunk;
            }
            break;
          }

          case "tool-input-start": {
            const streamChunks = this.chunkHandlers.handleToolInputStart(
              chunk,
              toolCallMap
            );
            for (const streamChunk of streamChunks) {
              yield streamChunk;
            }
            break;
          }

          case "tool-input-delta": {
            const streamChunks = this.chunkHandlers.handleToolInputDelta(
              chunk,
              toolCallMap
            );
            for (const streamChunk of streamChunks) {
              yield streamChunk;
            }
            break;
          }

          case "tool-result": {
            const streamChunk = this.chunkHandlers.handleToolResult(
              chunk,
              toolCallMap
            );
            if (streamChunk) {
              yield streamChunk;
            }
            break;
          }

          case "tool-error": {
            const streamChunk = this.chunkHandlers.handleToolError(chunk);
            if (streamChunk) {
              yield streamChunk;
            }
            break;
          }

          case "finish-step": {
            const streamChunk = this.chunkHandlers.handleFinishStep(chunk);
            if (streamChunk) {
              yield streamChunk;
            }
            break;
          }

          case "finish": {
            const streamChunks = this.chunkHandlers.handleFinish(chunk, model);
            for (const streamChunk of streamChunks) {
              yield streamChunk;
            }
            break;
          }

          case "error": {
            const streamChunk = this.chunkHandlers.handleError(chunk);
            yield streamChunk;
            break;
          }

          case "abort": {
            yield {
              type: "error",
              error: "Stream aborted",
              finishReason: "error",
            };
            break;
          }

          default: {
            console.debug("[STREAM_DEBUG] Unhandled chunk type", chunk.type);
            break;
          }
        }
      }
    } catch (error) {
      console.error("LLM Service Error:", error);
      yield {
        type: "error",
        error: error instanceof Error ? error.message : "Unknown error",
        finishReason: "error",
      };
    }
  }
}
