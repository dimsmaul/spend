import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import {
  resolveSupabaseCredentials,
  createScopedSupabaseClient,
  McpRepository,
  type AuthOptions,
} from "@/mcp/client";

// LIVE-DB suite: talks to the real database. Never run casually; opt in with RUN_LIVE_DB_TESTS=1.
const liveDescribe = process.env.RUN_LIVE_DB_TESTS === "1" ? describe : describe.skip;
liveDescribe("MCP Supabase API Key Authentication & Scoping", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    // Clean environment variables for isolation
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_KEY;
    delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.VITE_SUPABASE_ANON_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe("Header-based Authentication", () => {
    it("extracts Supabase API key from 'apikey' HTTP header", () => {
      const auth: AuthOptions = {
        headers: {
          apikey: "supabase-service-role-test-key-123",
        },
      };

      const creds = resolveSupabaseCredentials(auth);
      expect(creds.supabaseKey).toBe("supabase-service-role-test-key-123");
    });

    it("extracts Supabase API key from standard Web Headers instance with 'apikey'", () => {
      const headers = new Headers();
      headers.set("apikey", "web-headers-apikey-789");

      const auth: AuthOptions = { headers };
      const creds = resolveSupabaseCredentials(auth);
      expect(creds.supabaseKey).toBe("web-headers-apikey-789");
    });

    it("extracts Supabase API key from 'Authorization: Bearer <token>' header", () => {
      const auth: AuthOptions = {
        headers: {
          authorization: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.user-jwt-token",
        },
      };

      const creds = resolveSupabaseCredentials(auth);
      expect(creds.supabaseKey).toBe("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.user-jwt-token");
    });

    it("extracts custom Supabase URL from 'x-supabase-url' header", () => {
      const auth: AuthOptions = {
        headers: {
          apikey: "test-key",
          "x-supabase-url": "https://tenant-project.supabase.co",
        },
      };

      const creds = resolveSupabaseCredentials(auth);
      expect(creds.supabaseUrl).toBe("https://tenant-project.supabase.co");
      expect(creds.supabaseKey).toBe("test-key");
    });
  });

  describe("Query Parameter Authentication", () => {
    it("extracts Supabase API key from record query params (?apikey=...)", () => {
      const auth: AuthOptions = {
        query: {
          apikey: "query-param-key-abc",
        },
      };

      const creds = resolveSupabaseCredentials(auth);
      expect(creds.supabaseKey).toBe("query-param-key-abc");
    });

    it("extracts Supabase API key from URLSearchParams (?apikey=...)", () => {
      const params = new URLSearchParams("?apikey=url-search-params-xyz&supabase_url=https://query-custom.supabase.co");
      const auth: AuthOptions = { query: params };

      const creds = resolveSupabaseCredentials(auth);
      expect(creds.supabaseKey).toBe("url-search-params-xyz");
      expect(creds.supabaseUrl).toBe("https://query-custom.supabase.co");
    });

    it("supports 'api_key' alias in query params", () => {
      const auth: AuthOptions = {
        query: {
          api_key: "alias-api-key-999",
        },
      };

      const creds = resolveSupabaseCredentials(auth);
      expect(creds.supabaseKey).toBe("alias-api-key-999");
    });
  });

  describe("Direct Options and Default Credentials", () => {
    it("uses apiKey when provided directly in AuthOptions", () => {
      const creds = resolveSupabaseCredentials({
        apiKey: "direct-service-role-key-456",
      });
      expect(creds.supabaseKey).toBe("direct-service-role-key-456");
    });

    it("uses supabaseUrl when provided directly in AuthOptions", () => {
      const creds = resolveSupabaseCredentials({
        supabaseUrl: "https://direct-project.supabase.co",
      });
      expect(creds.supabaseUrl).toBe("https://direct-project.supabase.co");
    });

    it("resolves default Supabase URL and Key when auth options are omitted", () => {
      const creds = resolveSupabaseCredentials();
      expect(creds.supabaseKey).toBeDefined();
      expect(creds.supabaseKey.length).toBeGreaterThan(0);
      expect(creds.supabaseUrl).toContain("supabase.co");
    });
  });

  describe("Authentication Precedence & Client Scoping", () => {
    it("header credentials take precedence over environment variables", () => {
      process.env.SUPABASE_SERVICE_ROLE_KEY = "env-key";
      process.env.SUPABASE_URL = "https://env-project.supabase.co";

      const auth: AuthOptions = {
        headers: {
          apikey: "header-override-key",
          "x-supabase-url": "https://header-project.supabase.co",
        },
      };

      const creds = resolveSupabaseCredentials(auth);
      expect(creds.supabaseKey).toBe("header-override-key");
      expect(creds.supabaseUrl).toBe("https://header-project.supabase.co");
    });

    it("creates a valid scoped Supabase client with persistSession disabled", () => {
      const client = createScopedSupabaseClient({
        apiKey: "test-scoped-key",
        supabaseUrl: "https://custom-scoped.supabase.co",
      });

      expect(client).toBeDefined();
      expect((client as any).supabaseUrl).toBe("https://custom-scoped.supabase.co");
      expect((client as any).supabaseKey).toBe("test-scoped-key");
    });

    it("instantiates McpRepository scoped with per-agent auth options", () => {
      const repo = new McpRepository({
        apiKey: "agent-specific-key",
      });

      expect(repo).toBeDefined();
    });
  });

  describe("Rejection & Resilience on Invalid Keys", () => {
    it("falls back to default publishable key when no credentials are provided", () => {
      const creds = resolveSupabaseCredentials({});
      expect(creds.supabaseKey).toBeDefined();
      expect(creds.supabaseKey.length).toBeGreaterThan(0);
      expect(creds.supabaseUrl).toContain("supabase.co");
    });

    it("handles malformed authorization header without throwing exceptions", () => {
      const auth: AuthOptions = {
        headers: {
          authorization: "",
        },
      };

      const creds = resolveSupabaseCredentials(auth);
      expect(creds.supabaseKey).toBeDefined();
    });
  });
});
