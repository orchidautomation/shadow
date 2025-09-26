import type { Message } from "@repo/types";
import { Eye } from "lucide-react";
import { useAgentEnvironment } from "@/components/agent-environment/agent-environment-context";
import { ToolTypes } from "@repo/types";
import { ToolComponent } from "./tool";

export function ReadFileTool({ message }: { message: Message }) {
  const { updateSelectedFilePath, openAgentEnvironment } = useAgentEnvironment();

  const toolMeta = message.metadata?.tool;
  if (!toolMeta) return null;

  const { input, status } = toolMeta;
  const filePath = (input?.target_file as string) || "";
  const startLine = input?.start_line_one_indexed as number | undefined;
  const endLine = input?.end_line_one_indexed_inclusive as number | undefined;

  const lineRange =
    startLine && endLine ? `${startLine}-${endLine}` : undefined;

  const isLoading = status === "RUNNING";

  return (
    <ToolComponent
      icon={<Eye />}
      type={ToolTypes.READ_FILE}
      title={filePath}
      suffix={lineRange}
      showFileIcon={filePath}
      isLoading={isLoading}
      onClick={() => {
        updateSelectedFilePath(filePath);
        openAgentEnvironment();
      }}
    />
  );
}
