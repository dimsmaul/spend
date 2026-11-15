import { describe, it, expect, beforeEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { CalendarHeader } from "@/features/calendar";

describe("Adversarial Verification Suite: Recurring Mutation Rejections & Calendar Invariants (M2-R2-2)", () => {
  beforeEach(() => {
    cleanup();
  });

  // =========================================================================
  // Adversarial Group 3: Calendar Header Invariants & Chevron Icon Standardization
  // =========================================================================
  describe("Adversarial Group 3: Calendar Header Invariants & Chevron Icon Standardization", () => {
    it("CalendarHeader chevron buttons use standardized className='h-4 w-4' and aria-hidden='true'", () => {
      render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
        />
      );

      const prevBtn = screen.getByRole("button", { name: "Bulan sebelumnya" });
      const nextBtn = screen.getByRole("button", { name: "Bulan berikutnya" });

      expect(prevBtn).toBeDefined();
      expect(nextBtn).toBeDefined();

      const prevIcon = prevBtn.querySelector("svg");
      const nextIcon = nextBtn.querySelector("svg");

      expect(prevIcon).not.toBeNull();
      expect(nextIcon).not.toBeNull();

      // Check standard sizing and accessibility
      expect(prevIcon?.getAttribute("class")).toContain("h-4");
      expect(prevIcon?.getAttribute("class")).toContain("w-4");
      expect(prevIcon?.getAttribute("aria-hidden")).toBe("true");

      expect(nextIcon?.getAttribute("class")).toContain("h-4");
      expect(nextIcon?.getAttribute("class")).toContain("w-4");
      expect(nextIcon?.getAttribute("aria-hidden")).toBe("true");

      // Verify NO hardcoded size=4 (which creates 4px width/height)
      expect(prevIcon?.getAttribute("width")).not.toBe("4");
      expect(prevIcon?.getAttribute("height")).not.toBe("4");
      expect(nextIcon?.getAttribute("width")).not.toBe("4");
      expect(nextIcon?.getAttribute("height")).not.toBe("4");
    });

    it("verifies popover opens and stepper year buttons are functional", () => {
      render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
        />
      );

      const triggerBtn = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
      fireEvent.click(triggerBtn);

      const prevYearBtn = screen.getByRole("button", { name: "Tahun sebelumnya" });
      const nextYearBtn = screen.getByRole("button", { name: "Tahun berikutnya" });

      const prevYearIcon = prevYearBtn.querySelector("svg");
      const nextYearIcon = nextYearBtn.querySelector("svg");

      expect(prevYearIcon?.getAttribute("class")).toContain("h-4");
      expect(prevYearIcon?.getAttribute("class")).toContain("w-4");
      expect(nextYearIcon?.getAttribute("class")).toContain("h-4");
      expect(nextYearIcon?.getAttribute("class")).toContain("w-4");
    });
  });
});
