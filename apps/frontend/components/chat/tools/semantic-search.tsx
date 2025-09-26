import type { Message, SemanticSearchToolResult } from "@repo/types";
import { File, Folder, ScanSearch, Plus } from "lucide-react";
import { ToolTypes } from "@repo/types";
import { ToolComponent } from "./tool";

export function SemanticSearchTool({ message }: { message: Message }) {
  const toolMeta = message.metadata?.tool;
  if (!toolMeta) return null;

  const { input, status, output } = toolMeta;
  const rawResult = output ?? (toolMeta as unknown as { result?: unknown }).result;
  const query = (input?.query as string) || "";
  const targetDirectories = input?.targetDirectories as string[] | undefined;

  let parsedResult: SemanticSearchToolResult | null = null;
  try {
    parsedResult =
      typeof rawResult === "string"
        ? (JSON.parse(rawResult) as SemanticSearchToolResult)
        : (rawResult as SemanticSearchToolResult | null);
  } catch {
    // If parsing fails, we'll show the raw result
  }

  const hasResult = rawResult !== undefined && rawResult !== null;

  return (
    <ToolComponent
      icon={<ScanSearch />}
      type={ToolTypes.SEMANTIC_SEARCH}
      title={`"${query}"`}
      collapsible
    >
      {targetDirectories && targetDirectories.length > 0 && (
        <div className="mb-2 flex items-center gap-1">
          <Folder className="text-muted-foreground size-4 shrink-0" />
          <div className="text-muted-foreground text-xs">
            in{" "}
            {targetDirectories.map((dir: string) => (
              <code
                key={dir}
                className="mx-0.5 rounded bg-gray-100 px-1 py-0.5 dark:bg-gray-800/50"
              >
                {dir}
              </code>
            ))}
          </div>
        </div>
      )}

      {hasResult &&
        status === "COMPLETED" &&
        (parsedResult ? (
          parsedResult.success ? (
            <div className="flex flex-col gap-0.5">
              {parsedResult.results.slice(0, 10).map((item) => (
                <div key={item.id} className="flex items-center gap-2 py-px">
                  <File className="size-4 shrink-0" />
                  <span className="truncate">
                    {item.filePath}{" "}
                    {item.lineStart > 0 && (
                      <span>
                        ({item.lineStart}-{item.lineEnd})
                      </span>
                    )}
                  </span>
                  <span className="text-muted-foreground">
                    {(item.relevance * 100).toFixed(0)}%
                  </span>
                </div>
              ))}
              {parsedResult.results.length > 10 && (
                <div className="flex items-center gap-2 py-px opacity-70">
                  <Plus className="size-4" />
                  <span>{parsedResult.results.length - 10} more...</span>
                </div>
              )}
              {parsedResult.results.length === 0 && <div>No results found</div>}
            </div>
          ) : (
            <div className="text-destructive">
              {parsedResult.message || "Error searching codebase"}
            </div>
          )
        ) : (
          <div className="text-destructive">Failed to parse search results</div>
        ))}
    </ToolComponent>
  );
}
