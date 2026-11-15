import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { spawn } from "node:child_process";
import path from "node:path";
import { startMcpHttpServer } from "@/mcp/index";
import {
  handleAddTransaction,
  handleManageInboxReceipts,
  handleGenerateFinancialReport,
  handleCheckBalances,
} from "@/mcp/tools";
import { fallbackStore } from "@/mcp/client";

function parseToolResult<T = any>(res: { content: Array<{ type: string; text: string }>; isError?: boolean }): T {
  expect(res.content).toBeDefined();
  expect(res.content.length).toBeGreaterThan(0);
  expect(res.content[0].type).toBe("text");
  return JSON.parse(res.content[0].text);
}

// LIVE-DB suite: writes to the real database. Never run casually; opt in with RUN_LIVE_DB_TESTS=1.
const liveDescribe = process.env.RUN_LIVE_DB_TESTS === "1" ? describe : describe.skip;
liveDescribe("Adversarial MCP Server Stress & Rigor Suite", () => {
  beforeEach(() => {
    fallbackStore.reset();
  });

  // =========================================================================
  // 1. stdio Transport Stress
  // =========================================================================
  describe("1. stdio Transport Stress & Non-JSON-RPC Isolation", () => {
    it("survives malformed payloads, empty frames, and truncated strings without crashing or stdout leaks", async () => {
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

      // 1. Empty frames and random whitespace
      proc.stdin.write("\n\n   \n\t\n\r\n");

      // 2. Malformed JSON payloads
      proc.stdin.write("{ invalid json syntax }\n");
      proc.stdin.write("[1, 2, 3, true, false]\n");
      proc.stdin.write("null\n");
      proc.stdin.write("\"just a raw string\"\n");
      proc.stdin.write("123456789\n");

      // 3. Truncated JSON-RPC strings
      proc.stdin.write("{\"jsonrpc\": \"2.0\", \"method\": \"tools/li\n");
      proc.stdin.write("{\"jsonrpc\": \"2.0\", \"id\": 99, \"params\": {\"foo\": \n");

      // 4. Large garbage buffer (100KB)
      proc.stdin.write("x".repeat(100000) + "\n");

      // Small delay to let stdio process all the junk
      await new Promise((r) => setTimeout(r, 400));

      // 5. Send a legitimate initialize request
      const initReq =
        JSON.stringify({
          jsonrpc: "2.0",
          id: "probe-init",
          method: "initialize",
          params: {
            protocolVersion: "2024-11-05",
            capabilities: {},
            clientInfo: { name: "adversarial-tester", version: "1.0.0" },
          },
        }) + "\n";
      proc.stdin.write(initReq);

      // 6. Send a legitimate ping request
      const pingReq =
        JSON.stringify({
          jsonrpc: "2.0",
          id: "probe-ping",
          method: "ping",
        }) + "\n";
      proc.stdin.write(pingReq);

      // Wait for response
      await new Promise((r) => setTimeout(r, 600));

      // Assert process is still alive and did not exit abnormally
      expect(proc.exitCode).toBeNull();

      // Cleanly terminate
      proc.kill("SIGTERM");

      // Verify stdout was captured
      expect(stdoutRaw.length).toBeGreaterThan(0);

      // Split into non-empty lines
      const stdoutLines = stdoutRaw
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0);

      expect(stdoutLines.length).toBeGreaterThanOrEqual(1);

      // Rigor: Assert EVERY line in stdout is strictly valid JSON-RPC
      for (const line of stdoutLines) {
        let parsed: any;
        expect(() => {
          parsed = JSON.parse(line);
        }).not.toThrow();

        expect(parsed).toBeDefined();
        expect(typeof parsed).toBe("object");
        expect(parsed.jsonrpc).toBe("2.0");
      }

      // Assert stdout NEVER contains debug logs, console outputs, or stack traces
      expect(stdoutRaw).not.toMatch(/\[spend-mcp\]/);
      expect(stdoutRaw).not.toMatch(/listening on/i);
      expect(stdoutRaw).not.toMatch(/SyntaxError/);
      expect(stdoutRaw).not.toMatch(/console\./);
      expect(stdoutRaw).not.toMatch(/Error:/);

      // Verify the legitimate responses were delivered
      const receivedIds = stdoutLines.map((l) => JSON.parse(l).id);
      expect(receivedIds).toContain("probe-init");
      expect(receivedIds).toContain("probe-ping");
    });
  });

  // =========================================================================
  // 2. HTTP/SSE Transport Concurrency & Session Isolation
  // =========================================================================
  describe("2. HTTP/SSE Transport Concurrency & Isolation", () => {
    let httpServer: ReturnType<typeof startMcpHttpServer>;
    let baseUrl: string;

    beforeEach(() => {
      httpServer = startMcpHttpServer(0);
      baseUrl = `http://localhost:${httpServer.server.port}`;
    });

    afterEach(async () => {
      await httpServer.close();
    });

    it("supports multiple concurrent SSE sessions, maintains stream isolation, and cleans up on disconnect", async () => {
      const NUM_CLIENTS = 6;
      const clients: Array<{
        sessionId: string;
        response: Response;
        reader: ReadableStreamDefaultReader<Uint8Array>;
      }> = [];

      // 1. Concurrently spawn NUM_CLIENTS SSE clients
      await Promise.all(
        Array.from({ length: NUM_CLIENTS }).map(async () => {
          const resp = await fetch(`${baseUrl}/sse`, {
            headers: { Accept: "text/event-stream" },
          });
          expect(resp.status).toBe(200);

          const reader = resp.body!.getReader();
          const chunk = await reader.read();
          const text = new TextDecoder().decode(chunk.value);

          const match = text.match(/sessionId=([a-f0-9-]+)/);
          expect(match).not.toBeNull();
          const sessionId = match![1];

          clients.push({ sessionId, response: resp, reader });
        })
      );

      // Verify all session IDs are unique
      const sessionIds = clients.map((c) => c.sessionId);
      const uniqueSessionIds = new Set(sessionIds);
      expect(uniqueSessionIds.size).toBe(NUM_CLIENTS);

      // Verify server tracks all active sessions
      expect(httpServer.sessions.size).toBe(NUM_CLIENTS);

      // 2. Interleaved POST /messages requests across sessions
      // Send 2 distinct JSON-RPC requests per session concurrently
      const sendPromises = clients.flatMap((client, idx) => {
        const reqA = {
          jsonrpc: "2.0",
          id: `req-client-${idx}-A`,
          method: "ping",
        };
        const reqB = {
          jsonrpc: "2.0",
          id: `req-client-${idx}-B`,
          method: "tools/call",
          params: {
            name: "check_balances",
            arguments: { wallet_type: "CASH" },
          },
        };

        const postA = fetch(`${baseUrl}/messages?sessionId=${client.sessionId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reqA),
        });

        const postB = fetch(`${baseUrl}/messages?sessionId=${client.sessionId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reqB),
        });

        return [postA, postB];
      });

      const postResponses = await Promise.all(sendPromises);
      for (const res of postResponses) {
        expect(res.status).toBe(200);
      }

      // 3. Verify stream isolation: read SSE events from each client
      for (let idx = 0; idx < clients.length; idx++) {
        const client = clients[idx];
        const chunk = await client.reader.read();
        const eventText = new TextDecoder().decode(chunk.value);

        // Client must receive responses for client-${idx}
        expect(eventText).toContain(`req-client-${idx}`);

        // Client MUST NOT receive events belonging to other clients
        for (let other = 0; other < clients.length; other++) {
          if (other !== idx) {
            expect(eventText).not.toContain(`req-client-${other}`);
          }
        }
      }

      // 4. Test client disconnection and verify resources do not leak
      // Disconnect half of the clients
      const half = Math.floor(NUM_CLIENTS / 2);
      for (let i = 0; i < half; i++) {
        await clients[i].reader.cancel();
      }

      // Wait a moment for disconnect cleanup listeners to trigger
      await new Promise((r) => setTimeout(r, 100));

      // Active sessions should reflect the disconnection
      expect(httpServer.sessions.size).toBe(NUM_CLIENTS - half);

      // Disconnect remainder
      for (let i = half; i < NUM_CLIENTS; i++) {
        await clients[i].reader.cancel();
      }

      await new Promise((r) => setTimeout(r, 100));
      expect(httpServer.sessions.size).toBe(0);
    });

    it("handles POST /messages with unknown sessionId gracefully without crashing", async () => {
      const rpcReq = {
        jsonrpc: "2.0",
        id: "orphan-msg",
        method: "ping",
      };

      const resp = await fetch(`${baseUrl}/messages?sessionId=00000000-0000-0000-0000-000000000000`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rpcReq),
      });

      expect(resp.status).toBe(200);
      const body = await resp.json();
      expect(body.jsonrpc).toBe("2.0");
      expect(body.id).toBe("orphan-msg");
      expect(body.result).toEqual({});
    });
  });

  // =========================================================================
  // 3. Tool Mutation & Edge Case Rigor
  // =========================================================================
  describe("3. Tool Mutation & Edge Case Rigor", () => {
    const bcaWalletId = "11111111-1111-1111-1111-111111111111";

    describe("add_transaction Edge Cases", () => {
      it("rejects 0 amount with isError: true", async () => {
        const res = await handleAddTransaction({
          type: "EXPENSE",
          amount: 0,
          category: "Kuliner",
          description: "Zero amount test",
          wallet_id: bcaWalletId,
        });

        expect(res.isError).toBe(true);
        expect(res.content[0].text).toContain("greater than zero");
      });

      it("rejects negative amount with isError: true", async () => {
        const res = await handleAddTransaction({
          type: "EXPENSE",
          amount: -50000,
          category: "Kuliner",
          description: "Negative amount test",
          wallet_id: bcaWalletId,
        });

        expect(res.isError).toBe(true);
        expect(res.content[0].text).toContain("greater than zero");
      });

      it("rejects missing / non-existent wallet_id with isError: true", async () => {
        const res = await handleAddTransaction({
          type: "EXPENSE",
          amount: 50000,
          category: "Kuliner",
          description: "Invalid wallet test",
          wallet_id: "00000000-0000-0000-0000-000000000000",
        });

        expect(res.isError).toBe(true);
        expect(res.content[0].text.toLowerCase()).toContain("not found");
      });

      it("rejects transfer when source and destination wallet are identical", async () => {
        const res = await handleAddTransaction({
          type: "TRANSFER",
          amount: 100000,
          description: "Self transfer",
          wallet_id: bcaWalletId,
          to_wallet_id: bcaWalletId,
        });

        expect(res.isError).toBe(true);
        expect(res.content[0].text).toContain("Source and destination wallet cannot be the same");
      });

      it("rejects transfer when to_wallet_id is omitted", async () => {
        const res = await handleAddTransaction({
          type: "TRANSFER",
          amount: 100000,
          description: "Transfer missing destination",
          wallet_id: bcaWalletId,
        });

        expect(res.isError).toBe(true);
        expect(res.content[0].text).toContain("to_wallet_id is required");
      });

      it("handles massive amounts (10 Billion IDR) with exact arithmetic and budget impact", async () => {
        const TEN_BILLION = 10_000_000_000;
        const initialBcaBalance = 14500000;

        // 1. Massive INCOME
        const resIncome = await handleAddTransaction({
          type: "INCOME",
          amount: TEN_BILLION,
          category: "Pendapatan",
          description: "Series B Investment Funding",
          wallet_id: bcaWalletId,
          date: "2026-11-09",
        });

        expect(resIncome.isError).toBeUndefined();
        const dataIncome = parseToolResult(resIncome);
        expect(dataIncome.wallet_summary.source_wallet.new_balance).toBe(initialBcaBalance + TEN_BILLION);
        expect(dataIncome.wallet_balance_updated).toBe(initialBcaBalance + TEN_BILLION);

        // 2. Massive EXPENSE and budget impact
        const resExpense = await handleAddTransaction({
          type: "EXPENSE",
          amount: 5_000_000_000,
          category: "Investasi",
          description: "Acquisition buyout",
          wallet_id: bcaWalletId,
          date: "2026-11-09",
        });

        expect(resExpense.isError).toBeUndefined();
        const dataExpense = parseToolResult(resExpense);
        expect(dataExpense.wallet_summary.source_wallet.new_balance).toBe(
          initialBcaBalance + TEN_BILLION - 5_000_000_000
        );
        expect(dataExpense.budget_impact).toBeDefined();
        expect(dataExpense.budget_impact!.new_spent_amount).toBeGreaterThanOrEqual(5_000_000_000);
        expect(dataExpense.budget_impact!.is_over_budget).toBe(true);
      });

      it("maintains strict atomicity on failed transfer without deducting source wallet", async () => {
        const initialBca = 14500000;

        // Attempt transfer to invalid destination
        const res = await handleAddTransaction({
          type: "TRANSFER",
          amount: 5000000,
          description: "Transfer to nowhere",
          wallet_id: bcaWalletId,
          to_wallet_id: "non-existent-dest-uuid",
        });

        expect(res.isError).toBe(true);

        // Verify source wallet balance was NEVER deducted
        const checkRes = await handleCheckBalances({ wallet_id: bcaWalletId });
        const checkData = parseToolResult(checkRes);
        expect(checkData.wallets[0].balance).toBe(initialBca);
      });
    });

    describe("manage_inbox_receipts Edge Cases", () => {
      it("prevents double-approval with safe isError reporting", async () => {
        const inboxId = "inbox-1";

        // First approval
        const res1 = await handleManageInboxReceipts({
          action: "APPROVE",
          inbox_id: inboxId,
          wallet_id: bcaWalletId,
        });
        expect(res1.isError).toBeUndefined();

        // Second approval attempt
        const res2 = await handleManageInboxReceipts({
          action: "APPROVE",
          inbox_id: inboxId,
          wallet_id: bcaWalletId,
        });

        expect(res2.isError).toBe(true);
        expect(res2.content[0].text).toContain("already APPROVED");
      });

      it("rejects non-existent inbox UUIDs for APPROVE and DISCARD with isError", async () => {
        const badId = "non-existent-inbox-uuid-999";

        const resApprove = await handleManageInboxReceipts({
          action: "APPROVE",
          inbox_id: badId,
          wallet_id: bcaWalletId,
        });
        expect(resApprove.isError).toBe(true);
        expect(resApprove.content[0].text).toContain("not found");

        const resDiscard = await handleManageInboxReceipts({
          action: "DISCARD",
          inbox_id: badId,
        });
        expect(resDiscard.isError).toBe(true);
        expect(resDiscard.content[0].text).toContain("not found");
      });

      it("handles discarding an already discarded item safely and prevents approval of discarded item", async () => {
        const inboxId = "inbox-2";

        // 1. Initial discard
        const res1 = await handleManageInboxReceipts({
          action: "DISCARD",
          inbox_id: inboxId,
        });
        expect(res1.isError).toBeUndefined();
        const data1 = parseToolResult(res1);
        expect(data1.action).toBe("DISCARD");

        // 2. Discard again: verify safe idempotent handling
        const res2 = await handleManageInboxReceipts({
          action: "DISCARD",
          inbox_id: inboxId,
        });
        expect(res2.isError).toBeUndefined();

        // 3. Attempt to approve discarded item: must return error
        const resApprove = await handleManageInboxReceipts({
          action: "APPROVE",
          inbox_id: inboxId,
          wallet_id: bcaWalletId,
        });
        expect(resApprove.isError).toBe(true);
        expect(resApprove.content[0].text).toContain("DISCARDED and cannot be approved");
      });
    });

    describe("generate_financial_report Edge Cases & Distributions", () => {
      it("computes accurate health metrics across deficit scenario (High Expense, Zero Income)", async () => {
        // Use future period 2027-01 for isolated test scenario
        await handleAddTransaction({
          type: "EXPENSE",
          amount: 10000000,
          category: "Tagihan",
          description: "Big expense",
          wallet_id: bcaWalletId,
          date: "2027-01-05",
        });

        const res = await handleGenerateFinancialReport({ period: "2027-01" });
        expect(res.isError).toBeUndefined();

        const report = parseToolResult(res);
        expect(report.cashflow.income).toBe(0);
        expect(report.cashflow.expense).toBe(10000000);
        expect(report.cashflow.net_savings).toBe(0); // net savings cannot be negative
        expect(report.cashflow.savings_rate_pct).toBe(0);

        expect(report.financial_health).toBeDefined();
        expect(report.financial_health.savings_rate_score).toBe(0);
        expect(report.financial_health.score).toBeGreaterThanOrEqual(10);
        expect(report.financial_health.score).toBeLessThanOrEqual(100);
        expect(Number.isNaN(report.financial_health.score)).toBe(false);
      });

      it("computes accurate health metrics across extreme surplus scenario (High Income, Low Expense)", async () => {
        // Use future period 2027-02 for isolated test scenario
        await handleAddTransaction({
          type: "INCOME",
          amount: 50000000,
          category: "Pendapatan",
          description: "Bonus & Salary",
          wallet_id: bcaWalletId,
          date: "2027-02-01",
        });
        await handleAddTransaction({
          type: "EXPENSE",
          amount: 500000,
          category: "Kuliner",
          description: "Groceries",
          wallet_id: bcaWalletId,
          date: "2027-02-02",
        });

        const res = await handleGenerateFinancialReport({ period: "2027-02" });
        expect(res.isError).toBeUndefined();

        const report = parseToolResult(res);
        expect(report.cashflow.savings_rate_pct).toBe(99);
        expect(report.financial_health!.status).toBe("EXCELLENT");
        expect(report.financial_health!.score).toBeGreaterThanOrEqual(80);
      });

      it("handles zero transactions in period without NaN or Infinity division errors", async () => {
        // Use empty period 2027-03 with zero transactions
        const res = await handleGenerateFinancialReport({ period: "2027-03" });
        expect(res.isError).toBeUndefined();

        const report = parseToolResult(res);
        expect(report.cashflow.income).toBe(0);
        expect(report.cashflow.expense).toBe(0);
        expect(report.cashflow.savings_rate_pct).toBe(0);
        expect(report.category_breakdown).toEqual([]);

        expect(report.financial_health).toBeDefined();
        expect(Number.isNaN(report.financial_health.score)).toBe(false);
        expect(Number.isFinite(report.financial_health.score)).toBe(true);
      });
    });
  });

  // =========================================================================
  // 4. Auth Boundary
  // =========================================================================
  describe("4. Auth Boundary & Rejection Resilience", () => {
    let httpServer: ReturnType<typeof startMcpHttpServer>;
    let baseUrl: string;

    beforeEach(() => {
      httpServer = startMcpHttpServer(0);
      baseUrl = `http://localhost:${httpServer.server.port}`;
    });

    afterEach(async () => {
      await httpServer.close();
    });

    const invalidAuthHeaders: Array<{ name: string; headers: Record<string, string> }> = [
      { name: "apikey: invalid", headers: { apikey: "invalid" } },
      { name: "apikey: invalid-key", headers: { apikey: "invalid-key" } },
      { name: "apikey: bad-token", headers: { apikey: "bad-token" } },
      { name: "apikey: unauthorized", headers: { apikey: "unauthorized" } },
      { name: "apikey: expired", headers: { apikey: "expired" } },
      { name: "apikey: '' (empty string)", headers: { apikey: "" } },
      { name: "apikey: '   ' (whitespace string)", headers: { apikey: "   " } },
      { name: "Authorization: Bearer invalid-key", headers: { authorization: "Bearer invalid-key" } },
      { name: "Authorization: Bearer bad_key", headers: { authorization: "Bearer bad_key" } },
      { name: "Authorization: Bearer ", headers: { authorization: "Bearer " } },
      { name: "Authorization: Bearer", headers: { authorization: "Bearer" } },
      { name: "Authorization: '' (empty string)", headers: { authorization: "" } },
      { name: "x-require-auth without key", headers: { "x-require-auth": "true" } },
    ];

    for (const testCase of invalidAuthHeaders) {
      it(`rejects ${testCase.name} with HTTP 401 on /mcp`, async () => {
        const resp = await fetch(`${baseUrl}/mcp`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...testCase.headers,
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: "auth-test", method: "ping" }),
        });

        expect(resp.status).toBe(401);
        const body = await resp.json();
        expect(body.error).toBeDefined();
        expect(body.error.toLowerCase()).toContain("unauthorized");
      });

      it(`rejects ${testCase.name} with HTTP 401 on /sse`, async () => {
        const resp = await fetch(`${baseUrl}/sse`, {
          headers: {
            ...testCase.headers,
          },
        });

        expect(resp.status).toBe(401);
        const body = await resp.json();
        expect(body.error).toBeDefined();
      });
    }

    it("rejects invalid key passed as query parameter (?apikey=invalid-key)", async () => {
      const resp = await fetch(`${baseUrl}/mcp?apikey=invalid-key`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
      });

      expect(resp.status).toBe(401);
    });

    it("accepts valid Supabase API key with HTTP 200", async () => {
      const resp = await fetch(`${baseUrl}/mcp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: "sb_publishable_w_ESToPYaCNo9rZmaGFP7w_pW_vFfXk",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: "valid-key-test", method: "ping" }),
      });

      expect(resp.status).toBe(200);
      const body = await resp.json();
      expect(body.id).toBe("valid-key-test");
      expect(body.result).toEqual({});
    });
  });
});
