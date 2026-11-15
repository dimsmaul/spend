import React, { useState } from "react";
import { describe, it, expect, beforeEach } from "bun:test";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  SelectGroup,
  SelectLabel,
} from "@/components/ui/select";

describe("Global Dropdown Select Name Display (Requirement R4)", () => {
  beforeEach(() => {
    cleanup();
  });

  it("displays human-readable name instead of raw UUID for wallet selectors", () => {
    const wallets = [
      { id: "1111-2222-3333-4444", name: "BCA Tabungan Utama" },
      { id: "5555-6666-7777-8888", name: "Mandiri Payroll" },
    ];

    const { container } = render(
      <Select value="1111-2222-3333-4444">
        <SelectTrigger>
          <SelectValue placeholder="Pilih Dompet" />
        </SelectTrigger>
        <SelectContent>
          {wallets.map((w) => (
            <SelectItem key={w.id} value={w.id}>
              {w.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );

    const trigger = container.querySelector('[data-slot="select-trigger"]');
    expect(trigger).not.toBeNull();
    // Must display "BCA Tabungan Utama"
    expect(trigger?.textContent).toContain("BCA Tabungan Utama");
    // Must NOT display raw UUID in trigger button text
    expect(trigger?.textContent).not.toContain("1111-2222-3333-4444");
  });

  it("displays human-readable bank name instead of raw institution bank code", () => {
    const bankInstitutions = [
      { code: "BCA", name: "Bank Central Asia (BCA)" },
      { code: "MANDIRI", name: "Bank Mandiri" },
      { code: "014", name: "BCA Syariah" },
    ];

    const { container } = render(
      <Select value="014">
        <SelectTrigger>
          <SelectValue placeholder="Pilih Bank" />
        </SelectTrigger>
        <SelectContent>
          {bankInstitutions.map((inst) => (
            <SelectItem key={inst.code} value={inst.code}>
              {inst.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );

    const trigger = container.querySelector('[data-slot="select-trigger"]');
    expect(trigger?.textContent).toContain("BCA Syariah");
    expect(trigger?.textContent).not.toContain("014");
  });

  it("displays formatted label for uppercase enum values like recurring intervals", () => {
    const { container } = render(
      <Select value="MONTHLY">
        <SelectTrigger>
          <SelectValue placeholder="Pilih Interval" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="DAILY">Harian (Daily)</SelectItem>
          <SelectItem value="WEEKLY">Mingguan (Weekly)</SelectItem>
          <SelectItem value="MONTHLY">Bulanan (Monthly)</SelectItem>
          <SelectItem value="YEARLY">Tahunan (Yearly)</SelectItem>
        </SelectContent>
      </Select>
    );

    const trigger = container.querySelector('[data-slot="select-trigger"]');
    expect(trigger?.textContent).toContain("Bulanan (Monthly)");
    expect(trigger?.textContent).not.toContain("DAILY");
  });

  it("displays placeholder when no value is selected (null or undefined)", () => {
    const { container } = render(
      <Select value={null}>
        <SelectTrigger>
          <SelectValue placeholder="Pilih Dompet Anda" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="w-1">Dompet Utama</SelectItem>
          <SelectItem value="w-2">Dompet Saku</SelectItem>
        </SelectContent>
      </Select>
    );

    const trigger = container.querySelector('[data-slot="select-trigger"]');
    expect(trigger?.textContent).toContain("Pilih Dompet Anda");
    expect(trigger?.getAttribute("data-placeholder")).toBeDefined();
  });

  it("correctly resolves labels when SelectItem elements are grouped inside SelectGroup", () => {
    const { container } = render(
      <Select value="crypto-btc">
        <SelectTrigger>
          <SelectValue placeholder="Pilih Aset" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Bank</SelectLabel>
            <SelectItem value="bank-bca">BCA</SelectItem>
          </SelectGroup>
          <SelectGroup>
            <SelectLabel>Kripto</SelectLabel>
            <SelectItem value="crypto-btc">Bitcoin (BTC)</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
    );

    const trigger = container.querySelector('[data-slot="select-trigger"]');
    expect(trigger?.textContent).toContain("Bitcoin (BTC)");
  });

  it("updates display dynamically when options load asynchronously", () => {
    function AsyncSelectHarness() {
      const [items, setItems] = useState<Array<{ id: string; name: string }>>([]);
      const [selected, setSelected] = useState<string>("wallet-999");

      return (
        <div>
          <button
            type="button"
            data-testid="load-btn"
            onClick={() =>
              setItems([
                { id: "wallet-999", name: "Dompet Tabungan Masa Depan" },
                { id: "wallet-888", name: "Dompet Operasional" },
              ])
            }
          >
            Load
          </button>
          <Select value={selected} onValueChange={(val) => setSelected(val as string)}>
            <SelectTrigger>
              <SelectValue placeholder="Memuat..." />
            </SelectTrigger>
            <SelectContent>
              {items.map((it) => (
                <SelectItem key={it.id} value={it.id}>
                  {it.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      );
    }

    const { container } = render(<AsyncSelectHarness />);
    const trigger = container.querySelector('[data-slot="select-trigger"]');

    // Before loading, the wallet id is rendered as fallback if no matching item
    // Now trigger loading
    fireEvent.click(screen.getByTestId("load-btn"));

    // After loading, it must resolve to the human-readable name
    expect(trigger?.textContent).toContain("Dompet Tabungan Masa Depan");
    expect(trigger?.textContent).not.toContain("wallet-999");
  });
});
