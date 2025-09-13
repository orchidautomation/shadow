# MCP Support in Vercel AI SDK 5: Possibilities for Shadow

## Executive Summary

**YES**, Vercel AI SDK 5 has native MCP (Model Context Protocol) support! Shadow is **already using** the experimental MCP client from AI SDK v4, which means the migration to v5 will actually **improve and stabilize** the MCP integration rather than break it.

## Current State: Shadow's MCP Implementation

### Already Using AI SDK's MCP Support ✅
Shadow is **already leveraging** `experimental_createMCPClient` from AI SDK v4:
- Located in: `apps/server/src/agent/mcp/mcp-manager.ts`
- Using SSE transport for Context7 integration
- Custom tool name transformation for LLM compatibility
- Dynamic tool discovery and registration

### Current Implementation Features
1. **MCP Manager**: Centralized connection management
2. **Tool Transformation**: Converting MCP tool names (e.g., `context7:get-docs` → `context7_get_docs`)
3. **Dynamic Tool Loading**: Tools discovered at runtime from MCP servers
4. **Context7 Integration**: Already connected to Context7 MCP server for documentation lookup

## AI SDK 5 MCP Improvements

### 1. Stabilized MCP Support 🎯
- `experimental_createMCPClient` → `createMCPClient` (no longer experimental)
- Production-ready with better error handling
- Improved transport implementations (stdio, SSE)

### 2. Better Tool Alignment 🔧
AI SDK 5's tool structure now **matches MCP specification**:
```typescript
// AI SDK 4
{ parameters: schema }  // Old format

// AI SDK 5 (matches MCP)
{ inputSchema: schema, outputSchema?: schema }  // MCP-aligned
```

### 3. Enhanced Transport Options 🚀
- **stdio**: Local MCP servers (command-line tools)
- **SSE**: Remote MCP servers (current Context7 setup)
- **HTTP**: Future support for REST-based MCP servers

## Migration Possibilities & Benefits

### 1. Simplified Tool Transformation ✨
**Current Challenge**: Shadow manually transforms tool names for LLM compatibility
```typescript
// Current: Manual transformation
"context7:get-docs" → "context7_get_docs"
```

**AI SDK 5 Possibility**: Native handling of MCP tool formats
- Less custom code needed
- Better tool discovery
- Automatic schema validation

### 2. Multiple MCP Server Support 🌐
**Current**: Single Context7 server hardcoded

**AI SDK 5 Possibilities**:
```typescript
const mcpServers = [
  // Documentation server
  { name: "context7", transport: "sse", url: "https://mcp.context7.com" },
  
  // Local development tools
  { name: "git", transport: "stdio", command: "mcp-git-server" },
  
  // Database access
  { name: "postgres", transport: "stdio", command: "mcp-postgres" },
  
  // File system operations
  { name: "filesystem", transport: "stdio", command: "mcp-fs-server" },
  
  // Web browsing
  { name: "browser", transport: "sse", url: "https://mcp-browser.example" }
];
```

### 3. Dynamic Tool Schema Validation 🛡️
**AI SDK 5 Feature**: Built-in schema validation for MCP tools
```typescript
const tools = await mcpClient.tools({
  // Optional: Define expected schemas for compile-time checking
  schemas: {
    'get_docs': z.object({
      query: z.string(),
      limit: z.number().optional()
    })
  }
});
```

### 4. Improved Error Recovery 🔄
**Current**: Manual error handling and reconnection logic

**AI SDK 5**: Built-in resilience
- Automatic reconnection for SSE transport
- Better timeout handling
- Graceful degradation when servers unavailable

### 5. Tool Composition & Chaining 🔗
**New Possibility**: Combine multiple MCP servers seamlessly
```typescript
// Get documentation from Context7
// → Extract code examples
// → Run examples in sandbox (via another MCP server)
// → Return results
```

## Specific Opportunities for Shadow

### 1. Expand MCP Ecosystem 🌟
Add popular MCP servers without custom integration:
- **Brave Search**: Web search capabilities
- **GitHub**: Direct repository operations
- **Slack**: Team notifications
- **Linear**: Issue tracking
- **Notion**: Documentation access

### 2. Local Development Tools 💻
Enable local MCP servers for development:
```bash
# Install MCP servers locally
npm install -g @modelcontextprotocol/server-git
npm install -g @modelcontextprotocol/server-postgres
npm install -g @modelcontextprotocol/server-filesystem
```

### 3. Custom Shadow MCP Server 🏗️
Create Shadow-specific MCP server for:
- Advanced Git operations
- Docker container management
- Kubernetes deployment
- AWS resource management
- Custom indexing operations

### 4. MCP Tool Marketplace 🛍️
Enable users to:
- Browse available MCP servers
- One-click enable/disable
- Configure per-project
- Share custom MCP configurations

## Implementation Roadmap

### Phase 1: Migration Foundation (Part of AI SDK 5 upgrade)
- [x] Already using `experimental_createMCPClient`
- [ ] Update to stable `createMCPClient` in SDK 5
- [ ] Remove custom tool transformation logic
- [ ] Leverage native MCP-aligned tool schemas

### Phase 2: Expand MCP Support (Post-migration)
- [ ] Add configuration for multiple MCP servers
- [ ] Implement stdio transport for local servers
- [ ] Add UI for MCP server management
- [ ] Create MCP server discovery mechanism

### Phase 3: Shadow MCP Server (Future)
- [ ] Design Shadow-specific MCP protocol extensions
- [ ] Implement custom MCP server for Shadow operations
- [ ] Publish as open-source for community

## Code Simplification Example

### Current Implementation (AI SDK 4)
```typescript
// Complex tool wrapping and transformation
function createMCPToolWrapper(originalName: string, mcpTool: {...}) {
  const transformedName = transformMCPToolName(originalName);
  // ... 50+ lines of transformation logic
}
```

### With AI SDK 5
```typescript
// Simplified - AI SDK handles most complexity
const tools = await mcpClient.tools();
// Tools are already in correct format for AI SDK 5
```

## Risk Assessment

### Low Risk Areas ✅
- MCP client API is similar between v4 and v5
- Transport mechanisms remain compatible
- Context7 integration will continue working

### Areas Needing Attention ⚠️
- Tool name transformation logic may need updates
- Schema validation might be stricter in v5
- Some experimental features might have changed

## Recommendations

1. **Embrace Native MCP Support**: Remove custom transformation code where possible
2. **Expand MCP Usage**: Add 2-3 additional MCP servers post-migration
3. **User Choice**: Let users configure their own MCP servers
4. **Documentation**: Create guide for adding custom MCP servers
5. **Community**: Share Shadow's MCP configurations as templates

## Conclusion

The migration to AI SDK 5 is a **major opportunity** for Shadow's MCP integration:
- **Stabilization**: Move from experimental to production-ready
- **Simplification**: Remove custom transformation code
- **Expansion**: Easy addition of new MCP servers
- **Innovation**: Build Shadow-specific MCP capabilities

The fact that Shadow already uses AI SDK's MCP support means this migration will be **smoother** than expected, with immediate benefits and exciting future possibilities.

---

*Next Step: Update the main migration plan to highlight MCP improvements as a key benefit of upgrading to AI SDK 5.*