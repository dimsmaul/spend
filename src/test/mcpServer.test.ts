import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { spawn } from "node:child_process";
import path from "node:path";
import { createSpendMcpServer } from "@/mcp/server";
import { startMcpHttpServer, dispatchJsonRpc } from "@/mcp/index";

// LIVE-DB suite: writes to the real database. Never run casually; opt in with RUN_LIVE_DB_TESTS=1.
const liveDescribe = process.env.RUN_LIVE_DB_TESTS === "1" ? describe : describe.skip;
liveDescribe("MCP Server Core & Transport Suite", () => {
  describe("Server Initialization & Capabilities Registration", () => {
    it("initializes McpServer with serverInfo and tools capability", () => {
      const server = createSpendMcpServer();
      expect(server).toBeDefined();

      const serverAny = server as any;
      expect(serverAny.server._serverInfo.name).toBe("spend-mcp");
      expect(serverAny.server._serverInfo.version).toBe("1.0.0");
      expect(serverAny.server._capabilities.tools).toBeDefined();
    });

    it("registers all 6 financial tools with descriptions and schemas", () => {
      const server = createSpendMcpServer();
      const registeredTools = (server as any)._registeredTools;

      const expectedTools = [
        "check_balances",
        "add_transaction",
        "query_budgets",
        "get_investments_summary",
        "manage_inbox_receipts",
        "generate_financial_report",
      ];

      for (const toolName of expectedTools) {
        expect(registeredTools[toolName]).toBeDefined();
        expect(typeof registeredTools[toolName].description).toBe("string");
        expect(registeredTools[toolName].description.length).toBeGreaterThan(10);
        expect(registeredTools[toolName].inputSchema).toBeDefined();
      }
    });
  });

  describe("JSON-RPC 2.0 Dispatcher", () => {
    it("handles 'initialize' method per MCP protocol", async () => {
      const res = await dispatchJsonRpc({
        jsonrpc: "2.0",
        id: "init-1",
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "test-client", version: "1.0.0" },
        },
      });

      expect(res).toBeDefined();
      expect(res!.jsonrpc).toBe("2.0");
      expect(res!.id).toBe("init-1");

      const result = res!.result as any;
      expect(result.protocolVersion).toBe("2024-11-05");
      expect(result.serverInfo.name).toBe("spend-mcp");
      expect(result.serverInfo.version).toBe("1.0.0");
      expect(result.capabilities.tools).toBeDefined();
    });

    it("handles 'ping' method", async () => {
      const res = await dispatchJsonRpc({
        jsonrpc: "2.0",
        id: 99,
        method: "ping",
      });

      expect(res).toBeDefined();
      expect(res!.jsonrpc).toBe("2.0");
      expect(res!.id).toBe(99);
      expect(res!.result).toEqual({});
    });

    it("handles 'tools/list' and returns 6 tools", async () => {
      const res = await dispatchJsonRpc({
        jsonrpc: "2.0",
        id: "tools-list-1",
        method: "tools/list",
      });

      expect(res).toBeDefined();
      expect(res!.jsonrpc).toBe("2.0");

      const result = res!.result as any;
      expect(Array.isArray(result.tools)).toBe(true);
      expect(result.tools.length).toBe(6);

      const toolNames = result.tools.map((t: any) => t.name);
      expect(toolNames).toContain("check_balances");
      expect(toolNames).toContain("add_transaction");
      expect(toolNames).toContain("query_budgets");
      expect(toolNames).toContain("get_investments_summary");
      expect(toolNames).toContain("manage_inbox_receipts");
      expect(toolNames).toContain("generate_financial_report");
    });

    it("handles 'tools/call' for check_balances", async () => {
      const res = await dispatchJsonRpc({
        jsonrpc: "2.0",
        id: "call-1",
        method: "tools/call",
        params: {
          name: "check_balances",
          arguments: {},
        },
      });

      expect(res).toBeDefined();
      expect(res!.jsonrpc).toBe("2.0");
      expect(res!.id).toBe("call-1");

      const result = res!.result as any;
      expect(result.content).toBeDefined();
      expect(result.content[0].type).toBe("text");

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed.total_balance).toBe(24000000);
    });

    it("returns error code -32601 on unknown tool call", async () => {
      const res = await dispatchJsonRpc({
        jsonrpc: "2.0",
        id: "call-err",
        method: "tools/call",
        params: {
          name: "non_existent_tool",
          arguments: {},
        },
      });

      expect(res).toBeDefined();
      expect(res!.error).toBeDefined();
      const err = res!.error as any;
      expect(err.code).toBe(-32601);
      expect(err.message).toContain("Tool not found");
    });
  });

  describe("stdio Transport Communication & Log Isolation", () => {
    it("communicates over piped stdin/stdout with valid JSON-RPC 2.0 messages and zero stdout pollution", async () => {
      const mcpEntry = path.resolve(import.meta.dirname, "../mcp/index.ts");
      const proc = spawn("bun", ["run", mcpEntry, "--stdio"], {
        stdio: ["pipe", "pipe", "pipe"],
      });

      let stdoutRaw = "";
      let stderrRaw = "";

      proc.stdout.on("data", (chunk) => {
        stdoutRaw += chunk.toString();
      });

      proc.stderr.on("data", (chunk) => {
        stderrRaw += chunk.toString();
      });

      // Send initialize request
      const initReq =
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2024-11-05",
            capabilities: {},
            clientInfo: { name: "test-runner", version: "1.0.0" },
          },
        }) + "\n";

      proc.stdin.write(initReq);

      // Wait for response
      await new Promise((r) => setTimeout(r, 600));

      // Terminate process cleanly
      proc.kill("SIGTERM");

      expect(stdoutRaw.length).toBeGreaterThan(0);

      // Verify stdout contains ONLY valid JSON-RPC messages (each non-empty line must parse as JSON-RPC)
      const lines = stdoutRaw
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0);

      expect(lines.length).toBeGreaterThanOrEqual(1);

      for (const line of lines) {
        let parsed: any;
        expect(() => {
          parsed = JSON.parse(line);
        }).not.toThrow();

        expect(parsed.jsonrpc).toBe("2.0");
        expect(parsed.id).toBe(1);
        expect(parsed.result).toBeDefined();
        expect(parsed.result.serverInfo.name).toBe("spend-mcp");
      }

      // Verify stdout log isolation: NO console logs, debug messages, or info logs in stdout
      expect(stdoutRaw).not.toMatch(/\[spend-mcp\]/);
      expect(stdoutRaw).not.toMatch(/listening on/i);
      expect(stdoutRaw).not.toMatch(/console\.log/);
    });
  });

  describe("HTTP & SSE Transport", () => {
    let httpServer: ReturnType<typeof startMcpHttpServer>;
    let baseUrl: string;

    beforeEach(() => {
      httpServer = startMcpHttpServer(0); // Ephemeral port
      baseUrl = `http://localhost:${httpServer.server.port}`;
    });

    afterEach(async () => {
      await httpServer.close();
    });

    it("serves GET /health returning status ok", async () => {
      const resp = await fetch(`${baseUrl}/health`);
      expect(resp.status).toBe(200);

      const body = await resp.json();
      expect(body).toEqual({ status: "ok", name: "spend-mcp" });
    });

    it("serves GET /sse creating session and returning endpoint event", async () => {
      const resp = await fetch(`${baseUrl}/sse`, {
        headers: { Accept: "text/event-stream" },
      });

      expect(resp.status).toBe(200);
      expect(resp.headers.get("content-type")).toContain("text/event-stream");

      const reader = resp.body?.getReader();
      expect(reader).toBeDefined();

      const chunk = await reader!.read();
      const text = new TextDecoder().decode(chunk.value);

      expect(text).toContain("event: endpoint");
      expect(text).toContain("data: /messages?sessionId=");

      // Extract sessionId from endpoint data
      const match = text.match(/sessionId=([a-f0-9-]+)/);
      expect(match).not.toBeNull();
      const sessionId = match![1];

      // Verify session exists in server map
      expect(httpServer.sessions.has(sessionId)).toBe(true);

      // Clean up reader
      await reader!.cancel();
    });

    it("serves POST /messages?sessionId=... routing JSON-RPC requests", async () => {
      // 1. Establish SSE session
      const sseResp = await fetch(`${baseUrl}/sse`);
      const reader = sseResp.body?.getReader();
      const chunk = await reader!.read();
      const sseText = new TextDecoder().decode(chunk.value);
      const sessionId = sseText.match(/sessionId=([a-f0-9-]+)/)![1];

      // 2. Deliver JSON-RPC request via POST /messages
      const rpcReq = {
        jsonrpc: "2.0",
        id: "msg-123",
        method: "ping",
      };

      const postResp = await fetch(`${baseUrl}/messages?sessionId=${sessionId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rpcReq),
      });

      expect(postResp.status).toBe(200);
      const postBody = await postResp.json();
      expect(postBody.jsonrpc).toBe("2.0");
      expect(postBody.id).toBe("msg-123");
      expect(postBody.result).toEqual({});

      await reader!.cancel();
    });

    it("serves POST /mcp modern unified endpoint for tool calls", async () => {
      const rpcReq = {
        jsonrpc: "2.0",
        id: "mcp-call-1",
        method: "tools/call",
        params: {
          name: "check_balances",
          arguments: { wallet_type: "BANK" },
        },
      };

      const resp = await fetch(`${baseUrl}/mcp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rpcReq),
      });

      expect(resp.status).toBe(200);
      const body = await resp.json();
      expect(body.jsonrpc).toBe("2.0");
      expect(body.id).toBe("mcp-call-1");

      const parsed = JSON.parse(body.result.content[0].text);
      expect(parsed.wallets.length).toBe(2);
      expect(parsed.wallets.every((w: any) => w.type === "BANK")).toBe(true);
    });

    it("rejects request with HTTP 401 when invalid key is provided", async () => {
      const resp = await fetch(`${baseUrl}/mcp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: "invalid-key-token",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
      });

      expect(resp.status).toBe(401);
      const body = await resp.json();
      expect(body.error).toContain("Invalid Supabase API key");
    });
  });
});
