import type { Message, DirectoryListing } from "@repo/types";
import { File, Folder, FolderOpen, Plus } from "lucide-react";
import { ToolTypes } from "@repo/types";
import { ToolComponent } from "./tool";

export function ListDirTool({ message }: { message: Message }) {
  const toolMeta = message.metadata?.tool;
  if (!toolMeta) return null;

  const { input, status, output } = toolMeta;
  const path = (input?.relative_workspace_path as string) || "";

  const rawResult = output ?? (toolMeta as unknown as { result?: unknown }).result;

  let parsedResult: DirectoryListing | null = null;
  try {
    parsedResult =
      typeof rawResult === "string"
        ? (JSON.parse(rawResult) as DirectoryListing)
        : (rawResult as DirectoryListing | null);
  } catch {
    // If parsing fails, we'll show the raw result
  }

  const hasResult = rawResult !== undefined && rawResult !== null;

  return (
    <ToolComponent
      icon={<FolderOpen />}
      type={ToolTypes.LIST_DIR}
      title={path || "./"}
      collapsible
    >
      {hasResult && status === "COMPLETED" && (
        <div>
          {parsedResult?.success && parsedResult.contents ? (
            <div className="flex flex-col gap-0.5">
              {parsedResult.contents.slice(0, 10).map((item) => (
                <div key={item.name} className="flex items-center gap-2 py-px">
                  {item.isDirectory ? (
                    <Folder className="size-4" />
                  ) : (
                    <File className="size-4" />
                  )}
                  <span>{item.name}</span>
                </div>
              ))}
              {parsedResult.contents.length > 10 && (
                <div className="flex items-center gap-2 py-px opacity-70">
                  <Plus className="size-4" />
                  <span>{parsedResult.contents.length - 10} more...</span>
                </div>
              )}
              {parsedResult.contents.length === 0 && <div>Empty directory</div>}
            </div>
          ) : (
            <div className="text-destructive">
              Error listing files in directory
            </div>
          )}
        </div>
      )}
    </ToolComponent>
  );
}
