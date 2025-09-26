export interface ParsedMCPToolName {
  serverName: string;
  toolName: string;
  displayServerName: string;
  displayToolName: string;
}

/**
 * Transform MCP tool name from server:tool-name to server_tool_name for LLM compatibility
 * Replaces both colons (:) and hyphens (-) with underscores (_)
 */
export function transformMCPToolName(originalName: string): string {
  return originalName.replace(/[:-]/g, "_");
}

export function isOriginalMCPTool(toolName: string): boolean {
  return toolName.includes(":");
}

export function isTransformedMCPTool(toolName: string): boolean {
  return !isOriginalMCPTool(toolName) && toolName.includes("_");
}

export function isMCPTool(toolName: string): boolean {
  return isOriginalMCPTool(toolName) || isTransformedMCPTool(toolName);
}

export function parseMCPToolName(toolName: string): ParsedMCPToolName | null {
  let serverName: string | undefined;
  let toolNamePart: string | undefined;

  if (toolName.includes(":")) {
    // Original format: server:tool
    const parts = toolName.split(":");
    serverName = parts[0];
    toolNamePart = parts.slice(1).join(":");
  } else if (toolName.includes("_")) {
    const underscoreIndex = toolName.indexOf("_");
    if (underscoreIndex > 0) {
      serverName = toolName.substring(0, underscoreIndex);
      toolNamePart = toolName.substring(underscoreIndex + 1).replace(/_/g, "-");
    }
  }

  if (!serverName || !toolNamePart) {
    return null;
  }

  const displayServerName =
    serverName.charAt(0).toUpperCase() + serverName.slice(1);

  const displayToolName = toolNamePart
    .split(/[-_]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

  return {
    serverName,
    toolName: toolNamePart,
    displayServerName,
    displayToolName,
  };
}

export function getOriginalMCPToolName(
  transformedName: string
): string | undefined {
  if (isOriginalMCPTool(transformedName)) {
    return transformedName;
  }

  if (!transformedName.includes("_")) {
    return undefined;
  }

  const underscoreIndex = transformedName.indexOf("_");
  if (underscoreIndex <= 0) {
    return undefined;
  }

  const server = transformedName.substring(0, underscoreIndex);
  const tool = transformedName.substring(underscoreIndex + 1).replace(/_/g, "-");
  return `${server}:${tool}`;
}

// For frontend tool UI title
export function getMCPToolTitle(
  toolName: string,
  args: Record<string, any> = {}
): string {
  const originalName = getOriginalMCPToolName(toolName) || toolName;

  if (originalName === "context7:resolve-library-id") {
    const libraryName =
      args?.libraryName || args?.library || args?.name || "Unknown";
    return `Find Library "${libraryName}"`;
  }

  if (originalName === "context7:get-library-docs") {
    const libraryID =
      args?.context7CompatibleLibraryID ||
      args?.library ||
      args?.libraryId ||
      "Unknown";
    const topic = args?.topic || args?.query || args?.search || "Documentation";
    return `${libraryID} "${topic}"`;
  }

  const parsed = parseMCPToolName(toolName);
  return parsed ? parsed.displayToolName : toolName;
}

export function getMCPToolPrefix(toolName: string): string {
  const parsed = parseMCPToolName(toolName);
  return parsed ? parsed.displayServerName : "MCP";
}
