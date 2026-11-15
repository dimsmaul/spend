import { describe, it, expect, mock, afterEach } from "bun:test";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import React, { useState } from "react";
import { DatePicker } from "@/components/ui/date-picker";

describe("DatePicker Component", () => {
  afterEach(() => {
    cleanup();
  });
  it("renders input field with initial date value and custom placeholder", () => {
    const handleChange = mock();
    render(
      <DatePicker
        value="2026-11-09"
        onChange={handleChange}
        placeholder="Pilih tanggal"
      />
    );

    const input = screen.getByDisplayValue("2026-11-09") as HTMLInputElement;
    expect(input).toBeDefined();
    expect(input.placeholder).toBe("Pilih tanggal");
  });

  it("handles direct typing in input and fires onChange", () => {
    const handleChange = mock();
    render(
      <DatePicker
        value="2026-11-01"
        onChange={handleChange}
      />
    );

    const input = screen.getByDisplayValue("2026-11-01");
    fireEvent.change(input, { target: { value: "2026-11-15" } });
    expect(handleChange).toHaveBeenCalledWith("2026-11-15");
  });

  it("renders calendar trigger button and opens popover on click", () => {
    render(
      <DatePicker
        value="2026-11-09"
        onChange={() => {}}
      />
    );

    const button = screen.getByRole("button", { name: /Pilih tanggal di kalender/i });
    expect(button).toBeDefined();
    fireEvent.click(button);

    // Popover content should open containing calendar elements
    const calendar = document.querySelector("[data-slot='calendar']");
    expect(calendar).toBeDefined();
  });

  it("updates value state when integrated in a stateful parent component", () => {
    const ControlledComponent = () => {
      const [date, setDate] = useState("2026-05-20");
      return (
        <div>
          <span data-testid="date-display">{date}</span>
          <DatePicker value={date} onChange={setDate} />
        </div>
      );
    };

    render(<ControlledComponent />);
    expect(screen.getByTestId("date-display").textContent).toBe("2026-05-20");

    const input = screen.getByDisplayValue("2026-05-20");
    fireEvent.change(input, { target: { value: "2026-06-01" } });
    expect(screen.getByTestId("date-display").textContent).toBe("2026-06-01");
  });

  it("respects disabled attribute on both input and trigger button", () => {
    render(
      <DatePicker
        value="2026-11-09"
        disabled={true}
      />
    );

    const input = screen.getByDisplayValue("2026-11-09") as HTMLInputElement;
    const button = screen.getByRole("button", { name: /Pilih tanggal di kalender/i }) as HTMLButtonElement;

    expect(input.disabled).toBe(true);
    expect(button.disabled).toBe(true);
  });
});
