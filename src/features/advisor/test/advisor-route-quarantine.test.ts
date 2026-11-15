import { describe, it, expect } from "bun:test";

describe("Milestone 2 Empirical Challenger Suite: Calendar Popover (R1) & Recurring Controls (R8)", () => {
  describe("Suite 4: Cross-Milestone Regression Invariants & Advisor Quarantine", () => {
    it("strictly quarantines Advisor feature: advisor route remains registered and uncorrupted", async () => {
      const advisorPageModule = await import("@/features/advisor");
      expect((advisorPageModule as any).default || advisorPageModule.AdvisorPage).toBeDefined();

      const advisorApiModule = await import("@/features/advisor/query/advisor");
      expect(advisorApiModule.fetchAdvisorMessages).toBeDefined();
      expect(advisorApiModule.saveAdvisorMessage).toBeDefined();
    });
  });
});
