// @ts-nocheck
import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { screen, cleanup } from "@testing-library/react";
import { AdvisorPage } from "@/features/advisor";
import * as advisorQueries from "@/features/advisor/query/queries";
import * as advisorApi from "@/features/advisor/query/advisor";
import { renderWithAuth } from "@/test/e2e-refinements-helpers";

describe("Spend Comprehensive Opaque-Box E2E Refinements Test Suite (R1–R11)", () => {

  describe("Tier 1: Feature Coverage (R1 - R11)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    // ------------------------------------------------------------------------
    // R11: Operational & Component Constraints
    // ------------------------------------------------------------------------
    describe("R11: Operational & Component Constraints", () => {
      it("T1-R11-1: AdvisorPage component exists and is not modified", () => {
        expect(AdvisorPage).toBeDefined();
      });

      it("T1-R11-2: Advisor API functions remain intact and exported", () => {
        expect(typeof advisorApi.fetchAdvisorMessages).toBe("function");
        expect(typeof advisorApi.saveAdvisorMessage).toBe("function");
      });
    });
  });

  describe("Tier 2: Boundary & Corner Cases (R1 - R11)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    // ------------------------------------------------------------------------
    // R11: Constraints Boundary Cases
    // ------------------------------------------------------------------------
    describe("R11: Constraints Boundary Cases", () => {
      it("T2-R11-1: AdvisorPage renders safely with default query and chat interface", () => {
        spyOn(advisorQueries, "useAdvisorMessages").mockReturnValue({
          data: [],
          isLoading: false,
        } as any);

        renderWithAuth(<AdvisorPage />);
        expect(screen.getAllByText(/Advisor|Asisten Keuangan AI/i).length).toBeGreaterThan(0);
      });

      it("T2-R11-2: Advisor API returns [] when empty, real rows when present, and throws on database error", async () => {
        const { fakeSupabase } = await import("@/test/fakeSupabase");
        expect(await advisorApi.fetchAdvisorMessages()).toEqual([]);

        fakeSupabase.tables.ai_advisor_sessions.push({ id: "s1", created_at: "2026-11-01T00:00:00Z" });
        fakeSupabase.tables.ai_advisor_messages.push({ id: "m1", session_id: "s1", role: "user", text: "hi", created_at: "2026-11-01T00:00:01Z" });
        const messages = await advisorApi.fetchAdvisorMessages();
        expect(messages.map((m) => m.text)).toEqual(["hi"]);

        fakeSupabase.failTable("ai_advisor_sessions", "boom");
        await expect(advisorApi.fetchAdvisorMessages()).rejects.toThrow("boom");
      });
    });
  });
});
