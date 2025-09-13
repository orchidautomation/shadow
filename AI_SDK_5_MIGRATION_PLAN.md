# Vercel AI SDK 5 Migration Action Plan

## Executive Summary
Migrating Shadow from AI SDK v4.3.19 to v5.0.43 is **moderately complex** but achievable. The migration will require significant refactoring of core AI components but provides better performance, improved streaming, and cleaner APIs.

## Current State Analysis

### AI SDK Usage in Shadow
- **Current Version**: 4.3.19 (server & frontend), 3.4.33 (types package)
- **Provider Packages**: 
  - `@ai-sdk/anthropic` v1.2.12
  - `@ai-sdk/openai` v1.3.23
  - `@ai-sdk/groq` v2.0.2
  - `@openrouter/ai-sdk-provider` v0.7.3

### Core AI Components Affected
1. **Stream Processing** (`apps/server/src/agent/llm/streaming/stream-processor.ts`)
   - Heavy usage of `streamText` with tool streaming
   - Complex chunk handling for various stream types
   - Tool call repair mechanism

2. **Tool System** (`apps/server/src/agent/tools/index.ts`)
   - Extensive use of `tool()` function
   - MCP tool integration with dynamic tool wrapping
   - 17+ built-in tools with Zod schemas

3. **Text Generation** (6 files)
   - `generateText` for title generation, PR metadata, chat summarization
   - Shadow Wiki generation

4. **Frontend Integration** (`apps/frontend/`)
   - Real-time streaming via Socket.IO
   - Message part rendering

## Migration Complexity Assessment

### High Complexity Areas
1. **Message Structure Refactoring** ⚠️
   - Replace `.content` with `.parts` array throughout
   - Update `CoreMessage` → `ModelMessage`
   - Update `Message` → `UIMessage`
   - Refactor reasoning handling to use parts

2. **Tool System Overhaul** ⚠️
   - Change `parameters` → `inputSchema` in all 17+ tools
   - Update `args`/`result` → `input`/`output`
   - Refactor MCP tool wrapper for new format
   - Update tool call streaming (now default)

3. **Stream Processing** ⚠️
   - Update chunk handling for new start/delta/end pattern
   - Refactor tool call streaming logic
   - Update error handling for new formats

### Medium Complexity Areas
1. **API Parameter Updates**
   - `maxTokens` → `maxOutputTokens`
   - `maxSteps` → `stopWhen` configuration
   - Provider options to camelCase

2. **Import Path Updates**
   - Move React hooks to `@ai-sdk/react`
   - Update provider imports

### Low Complexity Areas
1. **Package Updates**
   - Update version numbers in package.json files
   - Run automated codemods

## Migration Action Plan

### Phase 1: Preparation (2-3 hours)
1. **Create feature branch**: `terragon/migrate-to-ai-sdk-5`
2. **Full backup**: Commit all current work
3. **Install migration tools**: 
   ```bash
   npm install -g @vercel/ai-codemod
   ```
4. **Document current behavior**: Record streaming patterns, tool calls

### Phase 2: Automated Migration (1-2 hours)
1. **Run Vercel AI SDK codemods**:
   ```bash
   npx @vercel/ai-codemod migrate-to-v5
   ```
2. **Update package versions**:
   ```json
   {
     "ai": "^5.0.43",
     "@ai-sdk/anthropic": "^2.0.0",
     "@ai-sdk/openai": "^1.0.0",
     "@ai-sdk/groq": "^1.0.0",
     "@ai-sdk/provider": "^1.0.0",
     "@ai-sdk/react": "^1.0.0"
   }
   ```
3. **Install updated packages**:
   ```bash
   npm install
   ```

### Phase 3: Manual Refactoring (8-12 hours)

#### 3.1 Tool System Migration (3-4 hours)
- [ ] Update all tool definitions (`parameters` → `inputSchema`)
- [ ] Refactor tool execution (`args`/`result` → `input`/`output`)
- [ ] Update MCP tool wrapper for new format
- [ ] Test each tool individually

#### 3.2 Stream Processing Migration (3-4 hours)
- [ ] Update `stream-processor.ts` for new chunk patterns
- [ ] Refactor chunk handlers for start/delta/end
- [ ] Update tool call streaming logic
- [ ] Update reasoning part handling

#### 3.3 Message Structure Migration (2-3 hours)
- [ ] Update all message type imports
- [ ] Refactor `.content` → `.parts` throughout
- [ ] Update message conversion utilities
- [ ] Update frontend message rendering

#### 3.4 Minor Updates (1-2 hours)
- [ ] Update `maxTokens` → `maxOutputTokens`
- [ ] Replace `maxSteps` with `stopWhen`
- [ ] Update provider options to camelCase
- [ ] Fix import paths

### Phase 4: Testing & Validation (3-4 hours)
1. **Unit Testing**:
   - [ ] Test all tools individually
   - [ ] Verify stream processing
   - [ ] Check message conversions

2. **Integration Testing**:
   - [ ] Test chat streaming end-to-end
   - [ ] Verify tool execution in chat
   - [ ] Test MCP tool integration
   - [ ] Verify PR generation
   - [ ] Test title generation

3. **Performance Testing**:
   - [ ] Compare streaming latency
   - [ ] Check memory usage
   - [ ] Verify error handling

### Phase 5: Deployment (1-2 hours)
1. **Code Review**: Review all changes
2. **Documentation**: Update README, API docs
3. **Staging Deploy**: Test in staging environment
4. **Production Deploy**: Roll out with monitoring

## Risk Assessment

### High Risks
1. **Breaking Changes in Streaming**: Could affect real-time chat experience
   - **Mitigation**: Extensive testing, feature flag for rollback

2. **Tool Execution Failures**: Could break core functionality
   - **Mitigation**: Individual tool testing, gradual rollout

### Medium Risks
1. **Type Mismatches**: TypeScript errors from changed interfaces
   - **Mitigation**: Strict type checking, incremental compilation

2. **Frontend Compatibility**: Socket.IO message format changes
   - **Mitigation**: Maintain backward compatibility layer initially

## Benefits of Migration

1. **Performance Improvements**:
   - Better streaming performance
   - Reduced memory usage
   - Faster tool execution

2. **Developer Experience**:
   - Cleaner API surface
   - Better TypeScript support
   - Simplified tool definitions

3. **Future Compatibility**:
   - Access to latest features
   - Continued support and updates
   - Better integration with Vercel ecosystem

## Estimated Timeline

- **Total Effort**: 18-25 hours
- **Calendar Time**: 3-5 days (with testing)
- **Team Size**: 1-2 developers

## Recommendation

**Proceed with migration** but plan carefully:
1. Allocate sufficient time for testing
2. Consider feature flag for gradual rollout
3. Maintain v4 branch for quick rollback
4. Focus on automated migration first, then manual fixes

## Next Steps

1. Review this plan with team
2. Schedule migration window
3. Create detailed test plan
4. Begin Phase 1 preparation

---

*Note: This plan is based on analysis of the current codebase and Vercel AI SDK 5 documentation. Actual migration complexity may vary based on edge cases and undocumented changes.*