import React, { useState } from "react";
import { describe, it, expect, beforeEach } from "bun:test";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  SelectGroup,
  SelectLabel,
  SelectSeparator,
} from "@/components/ui/select";
import { FinancialCalendar } from "../components/financial-calendar";
import { CalendarDateCell } from "../components/calendar-date-cell";
import { DayBreakdownDialog } from "../components/day-breakdown-dialog";
import type { CalendarCell } from "../hooks/calendar-utils";
import type { Transaction } from "@/types";

describe("Challenger R3-2 Empirical Stress Suite", () => {
  beforeEach(() => {
    cleanup();
  });

  /* -------------------------------------------------------------------------
   * PART 1: Global Dropdown Select Empirical Stress Tests
   * ------------------------------------------------------------------------- */
  describe("Part 1: Dropdown Select (<SelectValue> Label Resolution)", () => {
    describe("1.1 Async Option Updates & Dynamic Hydration", () => {
      it("resolves label dynamically when options transition from empty -> loaded", async () => {
        function AsyncHydrationHarness() {
          const [options, setOptions] = useState<Array<{ id: string; name: string }>>([]);
          const selectedId = "uuid-async-wallet-101";

          return (
            <div>
              <button
                type="button"
                data-testid="hydrate-btn"
                onClick={() =>
                  setOptions([
                    { id: "uuid-async-wallet-101", name: "Rekening Tabungan Valas USD" },
                    { id: "uuid-async-wallet-102", name: "Rekening Giro Operasional" },
                  ])
                }
              >
                Hydrate Options
              </button>
              <Select value={selectedId}>
                <SelectTrigger>
                  <SelectValue placeholder="Memuat Akun..." />
                </SelectTrigger>
                <SelectContent>
                  {options.map((opt) => (
                    <SelectItem key={opt.id} value={opt.id}>
                      {opt.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          );
        }

        const { container } = render(<AsyncHydrationHarness />);
        const trigger = container.querySelector('[data-slot="select-trigger"]');
        expect(trigger).not.toBeNull();

        // Before hydration: options array is empty; Base UI fallback may show id or placeholder
        expect(trigger?.textContent).not.toContain("Rekening Tabungan Valas USD");

        // Hydrate options asynchronously
        fireEvent.click(screen.getByTestId("hydrate-btn"));

        // After hydration: label MUST resolve to human-readable name
        expect(trigger?.textContent).toContain("Rekening Tabungan Valas USD");
        expect(trigger?.textContent).not.toContain("uuid-async-wallet-101");
      });

      it("handles options replacing / reloading with different labels", () => {
        function ReplaceOptionsHarness() {
          const [dataset, setDataset] = useState<"initial" | "updated">("initial");

          const itemsA = [{ id: "tx-cat-1", title: "Kategori Lama" }];
          const itemsB = [{ id: "tx-cat-1", title: "Kategori Baru Diperbarui" }];

          return (
            <div>
              <button
                type="button"
                data-testid="replace-btn"
                onClick={() => setDataset("updated")}
              >
                Ganti Dataset
              </button>
              <Select value="tx-cat-1">
                <SelectTrigger>
                  <SelectValue placeholder="Pilih Kategori" />
                </SelectTrigger>
                <SelectContent>
                  {(dataset === "initial" ? itemsA : itemsB).map((it) => (
                    <SelectItem key={it.id} value={it.id}>
                      {it.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          );
        }

        const { container } = render(<ReplaceOptionsHarness />);
        const trigger = container.querySelector('[data-slot="select-trigger"]');

        expect(trigger?.textContent).toContain("Kategori Lama");

        fireEvent.click(screen.getByTestId("replace-btn"));

        expect(trigger?.textContent).toContain("Kategori Baru Diperbarui");
        expect(trigger?.textContent).not.toContain("Kategori Lama");
      });
    });

    describe("1.2 Deeply Nested Children & Complex React Structure", () => {
      it("extracts labels through multiple layers of nested divs, wrappers, and groups", () => {
        const { container } = render(
          <Select value="crypto-eth">
            <SelectTrigger>
              <SelectValue placeholder="Pilih Aset Investasi" />
            </SelectTrigger>
            <SelectContent>
              <div className="custom-wrapper-level-1">
                <div className="custom-wrapper-level-2">
                  <SelectGroup>
                    <SelectLabel>Aset Kripto Terverifikasi</SelectLabel>
                    <SelectSeparator />
                    <div className="inner-flex-box">
                      <SelectItem value="crypto-btc">Bitcoin (BTC)</SelectItem>
                      <SelectItem value="crypto-eth">Ethereum (ETH)</SelectItem>
                    </div>
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Mata Uang Fiat</SelectLabel>
                    <SelectItem value="fiat-idr">Indonesian Rupiah (IDR)</SelectItem>
                  </SelectGroup>
                </div>
              </div>
            </SelectContent>
          </Select>
        );

        const trigger = container.querySelector('[data-slot="select-trigger"]');
        expect(trigger?.textContent).toContain("Ethereum (ETH)");
        expect(trigger?.textContent).not.toContain("crypto-eth");
      });

      it("handles custom React nodes inside SelectItem and prioritizes explicit label prop", () => {
        // Case A: Custom React nodes without explicit label prop
        const { container: containerA } = render(
          <Select value="bank-jago">
            <SelectTrigger>
              <SelectValue placeholder="Pilih Bank" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="bank-jago">
                <span data-testid="bank-badge" className="font-bold">
                  PT Bank Jago Tbk
                </span>
                <span className="text-xs text-muted-foreground"> (Kantor Pusat)</span>
              </SelectItem>
            </SelectContent>
          </Select>
        );

        const triggerA = containerA.querySelector('[data-slot="select-trigger"]');
        expect(triggerA?.textContent).toContain("PT Bank Jago Tbk");
        expect(triggerA?.textContent).toContain("(Kantor Pusat)");

        // Case B: Explicit label prop overrides complex children for trigger display
        const { container: containerB } = render(
          <Select value="bank-bca">
            <SelectTrigger>
              <SelectValue placeholder="Pilih Bank" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="bank-bca" label="BCA (Bank Central Asia)">
                <div className="flex items-center gap-2">
                  <span className="icon">🏦</span>
                  <span>BCA - Rekening Tahapan Gold</span>
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
        );

        const triggerB = containerB.querySelector('[data-slot="select-trigger"]');
        // When label is specified, it should take precedence
        expect(triggerB?.textContent).toContain("BCA (Bank Central Asia)");
      });

      it("handles conditional rendering inside SelectContent without throwing or corrupting items", () => {
        function ConditionalSelectHarness() {
          const [showBonus, setShowBonus] = useState(false);

          return (
            <div>
              <button
                type="button"
                data-testid="toggle-bonus"
                onClick={() => setShowBonus((prev) => !prev)}
              >
                Toggle Bonus
              </button>
              <Select value={showBonus ? "bonus-option" : "standard-option"}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih Jenis" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="standard-option">Standar Bulanan</SelectItem>
                  {showBonus && (
                    <SelectItem value="bonus-option">Bonus Akhir Tahun</SelectItem>
                  )}
                  {false}
                  {null}
                  {undefined}
                </SelectContent>
              </Select>
            </div>
          );
        }

        const { container } = render(<ConditionalSelectHarness />);
        const trigger = container.querySelector('[data-slot="select-trigger"]');

        expect(trigger?.textContent).toContain("Standar Bulanan");

        fireEvent.click(screen.getByTestId("toggle-bonus"));
        expect(trigger?.textContent).toContain("Bonus Akhir Tahun");

        fireEvent.click(screen.getByTestId("toggle-bonus"));
        expect(trigger?.textContent).toContain("Standar Bulanan");
      });
    });

    describe("1.3 Extreme Value Types & Boundary Conditions", () => {
      it("resolves UUID values to human-readable names", () => {
        const uuidValue = "a7b3c2d1-e5f6-4a9b-8c7d-0e1f2a3b4c5d";
        const { container } = render(
          <Select value={uuidValue}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={uuidValue}>Dompet Kas Operasional Kantor</SelectItem>
            </SelectContent>
          </Select>
        );

        const trigger = container.querySelector('[data-slot="select-trigger"]');
        expect(trigger?.textContent).toContain("Dompet Kas Operasional Kantor");
        expect(trigger?.textContent).not.toContain(uuidValue);
      });

      it("resolves bank codes with leading zeros (e.g. '014', '008', '002')", () => {
        const { container } = render(
          <Select value="014">
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="002">BRI (Bank Rakyat Indonesia)</SelectItem>
              <SelectItem value="008">Bank Mandiri</SelectItem>
              <SelectItem value="014">BCA (Bank Central Asia)</SelectItem>
            </SelectContent>
          </Select>
        );

        const trigger = container.querySelector('[data-slot="select-trigger"]');
        expect(trigger?.textContent).toContain("BCA (Bank Central Asia)");
        expect(trigger?.textContent).not.toContain("014");
      });

      it("resolves enum constants and screaming snake case identifiers", () => {
        const { container } = render(
          <Select value="RECURRING_INTERVAL_BIWEEKLY">
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="RECURRING_INTERVAL_DAILY">Setiap Hari</SelectItem>
              <SelectItem value="RECURRING_INTERVAL_WEEKLY">Setiap Minggu</SelectItem>
              <SelectItem value="RECURRING_INTERVAL_BIWEEKLY">Dua Mingguan</SelectItem>
              <SelectItem value="RECURRING_INTERVAL_MONTHLY">Setiap Bulan</SelectItem>
            </SelectContent>
          </Select>
        );

        const trigger = container.querySelector('[data-slot="select-trigger"]');
        expect(trigger?.textContent).toContain("Dua Mingguan");
        expect(trigger?.textContent).not.toContain("RECURRING_INTERVAL_BIWEEKLY");
      });

      it("handles empty string value (value='') with and without placeholder, and null value with SelectItem", () => {
        // In Base UI specification, value="" with placeholder considers "" as empty (unfilled)
        // just like native HTML <select>, so placeholder is shown:
        const { container: withPlaceholder } = render(
          <Select value="">
            <SelectTrigger>
              <SelectValue placeholder="Pilih Filter" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Semua Kategori (Semua)</SelectItem>
              <SelectItem value="food">Makanan</SelectItem>
            </SelectContent>
          </Select>
        );
        expect(withPlaceholder.querySelector('[data-slot="select-trigger"]')?.textContent).toContain("Pilih Filter");

        // When no placeholder is provided, Base UI resolves the empty string label:
        const { container: withoutPlaceholder } = render(
          <Select value="">
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Semua Kategori (Semua)</SelectItem>
              <SelectItem value="food">Makanan</SelectItem>
            </SelectContent>
          </Select>
        );
        expect(withoutPlaceholder.querySelector('[data-slot="select-trigger"]')?.textContent).toContain("Semua Kategori (Semua)");

        // When value={null} is paired with <SelectItem value={null}>, Base UI hasNullItemLabel resolves it:
        const { container: withNull } = render(
          <Select value={null}>
            <SelectTrigger>
              <SelectValue placeholder="Pilih Filter" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={null}>Semua (Tanpa Filter)</SelectItem>
              <SelectItem value="food">Makanan</SelectItem>
            </SelectContent>
          </Select>
        );
        expect(withNull.querySelector('[data-slot="select-trigger"]')?.textContent).toContain("Semua (Tanpa Filter)");
      });

      it("handles numeric values cleanly (e.g. 0, 100, 2026)", () => {
        const { container } = render(
          <Select value={0 as any}>
            <SelectTrigger>
              <SelectValue placeholder="Pilih Persentase" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={0 as any}>0% Bebas Bunga</SelectItem>
              <SelectItem value={5 as any}>5% Standar</SelectItem>
              <SelectItem value={10 as any}>10% Premium</SelectItem>
            </SelectContent>
          </Select>
        );

        const trigger = container.querySelector('[data-slot="select-trigger"]');
        expect(trigger?.textContent).toContain("0% Bebas Bunga");
      });

      it("handles special characters, whitespace, and symbols in values", () => {
        const complexVal = "category:f&b/restaurant#dinner 2026?";
        const { container } = render(
          <Select value={complexVal}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={complexVal}>Restoran & Makan Malam</SelectItem>
            </SelectContent>
          </Select>
        );

        const trigger = container.querySelector('[data-slot="select-trigger"]');
        expect(trigger?.textContent).toContain("Restoran & Makan Malam");
        expect(trigger?.textContent).not.toContain(complexVal);
      });

      it("respects directly provided items prop if passed explicitly to Select", () => {
        const customItems = [
          { value: "direct-1", label: "Explicit Label From Items Prop" },
          { value: "direct-2", label: "Another Explicit Label" },
        ];

        const { container } = render(
          <Select value="direct-1" items={customItems}>
            <SelectTrigger>
              <SelectValue placeholder="Pilih" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="direct-1">Children Label Should Be Overridden</SelectItem>
            </SelectContent>
          </Select>
        );

        const trigger = container.querySelector('[data-slot="select-trigger"]');
        expect(trigger?.textContent).toContain("Explicit Label From Items Prop");
      });

      it("resolves label correctly in uncontrolled mode via defaultValue", () => {
        const { container } = render(
          <Select defaultValue="val-uncontrolled">
            <SelectTrigger>
              <SelectValue placeholder="Pilih Nilai" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="val-1">Pilihan 1</SelectItem>
              <SelectItem value="val-uncontrolled">Pilihan Default Tanpa Kontrol</SelectItem>
            </SelectContent>
          </Select>
        );

        const trigger = container.querySelector('[data-slot="select-trigger"]');
        expect(trigger?.textContent).toContain("Pilihan Default Tanpa Kontrol");
      });

      it("resolves label of disabled SelectItem without breaking", () => {
        const { container } = render(
          <Select value="disabled-opt">
            <SelectTrigger>
              <SelectValue placeholder="Pilih" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active-opt">Pilihan Aktif</SelectItem>
              <SelectItem value="disabled-opt" disabled>
                Pilihan Tidak Aktif (Arsip)
              </SelectItem>
            </SelectContent>
          </Select>
        );

        const trigger = container.querySelector('[data-slot="select-trigger"]');
        expect(trigger?.textContent).toContain("Pilihan Tidak Aktif (Arsip)");
      });

      it("safely handles unmatched/unknown value without crashing", () => {
        const { container } = render(
          <Select value="unregistered-foreign-id">
            <SelectTrigger>
              <SelectValue placeholder="Fallback Placeholder" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="known-1">Item 1</SelectItem>
              <SelectItem value="known-2">Item 2</SelectItem>
            </SelectContent>
          </Select>
        );

        const trigger = container.querySelector('[data-slot="select-trigger"]');
        expect(trigger).not.toBeNull();
        // Base UI either falls back to the raw value or placeholder when value is unmatched
        expect(trigger?.textContent).toBeDefined();
      });

      it("supports multiple Select instances on the same page with isolated state", () => {
        const { container } = render(
          <div>
            <div data-testid="select-wallet">
              <Select value="w-1">
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="w-1">Dompet Utama</SelectItem>
                  <SelectItem value="w-2">Dompet Saku</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div data-testid="select-category">
              <Select value="cat-transport">
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cat-food">Makanan</SelectItem>
                  <SelectItem value="cat-transport">Transportasi Harian</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        );

        const walletTrigger = container.querySelector('[data-testid="select-wallet"] [data-slot="select-trigger"]');
        const categoryTrigger = container.querySelector('[data-testid="select-category"] [data-slot="select-trigger"]');

        expect(walletTrigger?.textContent).toContain("Dompet Utama");
        expect(walletTrigger?.textContent).not.toContain("Transportasi Harian");

        expect(categoryTrigger?.textContent).toContain("Transportasi Harian");
        expect(categoryTrigger?.textContent).not.toContain("Dompet Utama");
      });
    });
  });

  /* -------------------------------------------------------------------------
   * PART 2: Calendar Component Interactions Stress Tests
   * ------------------------------------------------------------------------- */
  describe("Part 2: Calendar Component Interactions", () => {
    const STRESS_TRANSACTIONS: Transaction[] = [
      {
        id: "tx-pill-1",
        type: "EXPENSE",
        amount: 85000,
        category: "Makanan",
        description: "Nasi Padang Spesial",
        date: "2026-11-12",
        wallet_id: "w-cash",
        wallet_name: "Uang Tunai",
      },
      {
        id: "tx-pill-2",
        type: "EXPENSE",
        amount: 250000,
        category: "Belanja",
        description: "Supermarket Bulanan",
        date: "2026-11-12",
        wallet_id: "w-bca",
        wallet_name: "BCA Tabungan",
      },
      {
        id: "tx-pill-3",
        type: "INCOME",
        amount: 5000000,
        category: "Gaji",
        description: "Freelance Project Bonus",
        date: "2026-11-12",
        wallet_id: "w-bca",
        wallet_name: "BCA Tabungan",
      },
      {
        id: "tx-pill-4",
        type: "EXPENSE",
        amount: 45000,
        category: "Transportasi",
        description: "Ojek Online",
        date: "2026-11-12",
        wallet_id: "w-gopay",
        wallet_name: "GoPay",
      },
    ];

    describe("2.1 Event Pill Click & stopPropagation", () => {
      it("stops propagation on event pill click, opens DayBreakdownDialog, and focuses the exact clicked transaction", async () => {
        let cellClickFired = false;

        const { container } = render(
          <div onClick={() => { cellClickFired = true; }}>
            <FinancialCalendar
              transactions={STRESS_TRANSACTIONS}
              initialYear={2026}
              initialMonth={11}
            />
          </div>
        );

        // Find cell for 2026-11-12
        const cell = container.querySelector('[data-date="2026-11-12"]');
        expect(cell).not.toBeNull();

        // Find event pills inside this cell
        const eventPills = cell!.querySelectorAll('[data-slot="event-pill"]');
        expect(eventPills.length).toBeGreaterThanOrEqual(2);

        // Click on the 2nd event pill ("Supermarket Bulanan")
        const targetPill = eventPills[1];
        expect(targetPill.textContent).toContain("Supermarket Bulanan");

        fireEvent.click(targetPill);

        // Propagation must NOT bubble to outer wrapper
        expect(cellClickFired).toBe(false);

        // Dialog must be opened
        await waitFor(() => {
          expect(screen.getByRole("dialog")).toBeDefined();
        });

        const dialog = screen.getByRole("dialog");
        expect(dialog.textContent).toContain("Kamis, 12 November 2026");

        // The focused transaction ("tx-pill-2") MUST have the focused styling
        // In DayBreakdownDialog: isFocused ? "bg-primary/10 border-primary/40 ring-1 ring-primary/30" : ""
        const txItems = dialog.querySelectorAll(".border-b, .last\\:border-0");
        let focusedItemFound = false;

        txItems.forEach((item) => {
          if (item.textContent?.includes("Supermarket Bulanan")) {
            expect(item.className).toContain("bg-primary/10");
            expect(item.className).toContain("ring-1");
            expect(item.className).toContain("ring-primary/30");
            focusedItemFound = true;
          } else if (item.textContent?.includes("Nasi Padang Spesial")) {
            // Other items MUST NOT have focused styling
            expect(item.className).not.toContain("ring-primary/30");
            expect(item.className).not.toContain("bg-primary/10");
          }
        });

        expect(focusedItemFound).toBe(true);
      });

      it("supports keyboard Enter/Space activation on event pill with stopPropagation", async () => {
        const { container } = render(
          <FinancialCalendar
            transactions={STRESS_TRANSACTIONS}
            initialYear={2026}
            initialMonth={11}
          />
        );

        const cell = container.querySelector('[data-date="2026-11-12"]');
        const firstPill = cell!.querySelector('[data-slot="event-pill"]');
        expect(firstPill).not.toBeNull();

        // Press Enter on first pill
        fireEvent.keyDown(firstPill!, { key: "Enter" });

        await waitFor(() => {
          expect(screen.getByRole("dialog")).toBeDefined();
        });

        const dialog = screen.getByRole("dialog");
        expect(dialog.textContent).toContain("Nasi Padang Spesial");

        // First item should be focused
        const txItems = dialog.querySelectorAll(".border-b, .last\\:border-0");
        let focusedCount = 0;
        txItems.forEach((item) => {
          if (item.className.includes("ring-primary/30")) {
            focusedCount++;
            expect(item.textContent).toContain("Nasi Padang Spesial");
          }
        });
        expect(focusedCount).toBe(1);
      });
    });

    describe("2.2 Date Cell Click Without Focused Transaction", () => {
      it("clicking date cell opens DayBreakdownDialog with NO focused transaction", async () => {
        const { container } = render(
          <FinancialCalendar
            transactions={STRESS_TRANSACTIONS}
            initialYear={2026}
            initialMonth={11}
          />
        );

        const cell = container.querySelector('[data-date="2026-11-12"]');
        expect(cell).not.toBeNull();

        // Click directly on the cell (not on a pill)
        fireEvent.click(cell!);

        await waitFor(() => {
          expect(screen.getByRole("dialog")).toBeDefined();
        });

        const dialog = screen.getByRole("dialog");
        expect(dialog.textContent).toContain("Kamis, 12 November 2026");

        // Verify that NO transaction row has focused highlight ring
        const txItems = dialog.querySelectorAll(".border-b, .last\\:border-0");
        expect(txItems.length).toBeGreaterThan(0);

        txItems.forEach((item) => {
          expect(item.className).not.toContain("ring-primary/30");
          expect(item.className).not.toContain("bg-primary/10");
        });
      });
    });

    describe("2.3 Overflow Badge '+ N lainnya' Interaction", () => {
      it("clicking '+ N lainnya' opens DayBreakdownDialog displaying all transactions without focusing any", async () => {
        let outerClickCount = 0;

        const { container } = render(
          <div onClick={() => { outerClickCount++; }}>
            <FinancialCalendar
              transactions={STRESS_TRANSACTIONS}
              initialYear={2026}
              initialMonth={11}
            />
          </div>
        );

        const cell = container.querySelector('[data-date="2026-11-12"]');
        expect(cell).not.toBeNull();

        // Total 4 transactions, maxVisiblePills = 2 -> overflow = 2
        const overflowBadge = cell!.querySelector('[data-slot="event-overflow"]');
        expect(overflowBadge).not.toBeNull();
        expect(overflowBadge?.textContent?.trim()).toBe("+2 lainnya");

        // Click overflow badge
        fireEvent.click(overflowBadge!);

        // stopPropagation prevented bubbling to the outer wrapper
        expect(outerClickCount).toBe(0);

        await waitFor(() => {
          expect(screen.getByRole("dialog")).toBeDefined();
        });

        const dialog = screen.getByRole("dialog");

        // All 4 transactions must be visible inside the dialog
        expect(dialog.textContent).toContain("Nasi Padang Spesial");
        expect(dialog.textContent).toContain("Supermarket Bulanan");
        expect(dialog.textContent).toContain("Freelance Project Bonus");
        expect(dialog.textContent).toContain("Ojek Online");

        // No item has focused ring
        const txItems = dialog.querySelectorAll(".border-b, .last\\:border-0");
        txItems.forEach((item) => {
          expect(item.className).not.toContain("ring-primary/30");
        });
      });

      it("supports keyboard Enter/Space activation on overflow badge", async () => {
        const { container } = render(
          <FinancialCalendar
            transactions={STRESS_TRANSACTIONS}
            initialYear={2026}
            initialMonth={11}
          />
        );

        const cell = container.querySelector('[data-date="2026-11-12"]');
        const overflowBadge = cell!.querySelector('[data-slot="event-overflow"]');
        expect(overflowBadge).not.toBeNull();

        fireEvent.keyDown(overflowBadge!, { key: "Enter" });

        await waitFor(() => {
          expect(screen.getByRole("dialog")).toBeDefined();
        });

        expect(screen.getByText("Freelance Project Bonus")).toBeDefined();
      });
    });

    describe("2.4 Subtle Focus, Ring, and Grid Styling Verifications", () => {
      it("verifies subtle ring-1 focus and selected state on CalendarDateCell", () => {
        const dummyCell: CalendarCell = {
          date: new Date(2026, 10, 15),
          dateString: "2026-11-15",
          dayNumber: 15,
          isCurrentMonth: true,
          isToday: false,
        };

        const { container, rerender } = render(
          <CalendarDateCell
            cell={dummyCell}
            daySpending={150000}
            transactions={[]}
            isSelected={false}
            onClick={() => {}}
          />
        );

        const cellEl = container.firstElementChild as HTMLElement;
        expect(cellEl).not.toBeNull();

        // Must have subtle focus ring-1
        expect(cellEl.className).toContain("focus-visible:ring-1");
        expect(cellEl.className).toContain("focus-visible:ring-ring/50");
        expect(cellEl.className).toContain("focus-visible:ring-inset");

        // When not selected, does not contain isSelected ring
        expect(cellEl.className).not.toContain("bg-accent/40");

        // Re-render as selected
        rerender(
          <CalendarDateCell
            cell={dummyCell}
            daySpending={150000}
            transactions={[]}
            isSelected={true}
            onClick={() => {}}
          />
        );

        // When selected, must use subtle ring-1 ring-ring/50 ring-inset (NOT ring-2 or ring-4)
        expect(cellEl.className).toContain("ring-1");
        expect(cellEl.className).toContain("ring-ring/50");
        expect(cellEl.className).toContain("ring-inset");
        expect(cellEl.className).toContain("bg-accent/40");
        expect(cellEl.className).not.toContain("ring-2");
        expect(cellEl.className).not.toContain("ring-4");
      });

      it("verifies seamless grid border styling rules", () => {
        const dummyCell: CalendarCell = {
          date: new Date(2026, 10, 15),
          dateString: "2026-11-15",
          dayNumber: 15,
          isCurrentMonth: true,
          isToday: false,
        };

        const { container } = render(
          <CalendarDateCell
            cell={dummyCell}
            daySpending={0}
            transactions={[]}
            isSelected={false}
            onClick={() => {}}
          />
        );

        const cellEl = container.firstElementChild as HTMLElement;
        // Contains border-r and border-b with Tailwind nth pseudo-classes
        expect(cellEl.className).toContain("border-r");
        expect(cellEl.className).toContain("border-b");
        expect(cellEl.className).toContain("[&:nth-child(7n)]:border-r-0");
        expect(cellEl.className).toContain("[&:nth-last-child(-n+7)]:border-b-0");
      });

      it("verifies today indicator renders dark/primary filled circular badge with white number", () => {
        const todayCell: CalendarCell = {
          date: new Date(2026, 10, 11),
          dateString: "2026-11-11",
          dayNumber: 11,
          isCurrentMonth: true,
          isToday: true,
        };

        const { container } = render(
          <CalendarDateCell
            cell={todayCell}
            daySpending={0}
            transactions={[]}
            isSelected={false}
            onClick={() => {}}
          />
        );

        const todayBadge = container.querySelector("span.bg-primary");
        expect(todayBadge).not.toBeNull();
        expect(todayBadge?.className).toContain("bg-primary");
        expect(todayBadge?.className).toContain("text-primary-foreground");
        expect(todayBadge?.className).toContain("rounded-full");
        expect(todayBadge?.className).toContain("h-6");
        expect(todayBadge?.className).toContain("w-6");
        expect(todayBadge?.textContent).toBe("11");
      });

      it("verifies dates outside current month render with dimmed/muted styling", () => {
        const outsideCell: CalendarCell = {
          date: new Date(2026, 9, 31),
          dateString: "2026-10-31",
          dayNumber: 31,
          isCurrentMonth: false,
          isToday: false,
        };

        const { container } = render(
          <CalendarDateCell
            cell={outsideCell}
            daySpending={0}
            transactions={[]}
            isSelected={false}
            onClick={() => {}}
          />
        );

        const cellEl = container.firstElementChild as HTMLElement;
        expect(cellEl.className).toContain("bg-muted/10");
        expect(cellEl.className).toContain("text-muted-foreground/40");
      });
    });

    describe("2.5 Header Navigation & State Transitions", () => {
      it("navigates months backwards and forwards cleanly without broken grid boundaries", () => {
        const { container } = render(
          <FinancialCalendar initialYear={2026} initialMonth={11} />
        );

        // Header shows "November 2026"
        expect(container.textContent).toContain("November 2026");

        // Find navigation buttons (< and >)
        const prevBtn = container.querySelector('button[aria-label="Bulan sebelumnya"]');
        const nextBtn = container.querySelector('button[aria-label="Bulan berikutnya"]');
        const todayBtn = container.querySelector('button[aria-label="Hari Ini"]');

        expect(prevBtn).not.toBeNull();
        expect(nextBtn).not.toBeNull();
        expect(todayBtn).not.toBeNull();

        // Navigate to October 2026
        fireEvent.click(prevBtn!);
        expect(container.textContent).toContain("Oktober 2026");

        // Navigate forward twice to December 2026
        fireEvent.click(nextBtn!);
        expect(container.textContent).toContain("November 2026");
        fireEvent.click(nextBtn!);
        expect(container.textContent).toContain("Desember 2026");

        // Reset with Hari Ini button
        fireEvent.click(todayBtn!);
        const currentYear = new Date().getFullYear();
        expect(container.textContent).toContain(String(currentYear));
      });
    });

    describe("2.6 Breakdown Edge Cases & Exact ID Targeting", () => {
      it("opens friendly empty state dialog when clicking cell with 0 transactions", async () => {
        const { container } = render(
          <FinancialCalendar
            transactions={[]}
            initialYear={2026}
            initialMonth={11}
          />
        );

        const cell = container.querySelector('[data-date="2026-11-20"]');
        expect(cell).not.toBeNull();
        fireEvent.click(cell!);

        await waitFor(() => {
          expect(screen.getByRole("dialog")).toBeDefined();
        });

        const dialog = screen.getByRole("dialog");
        expect(dialog.textContent).toContain("Jumat, 20 November 2026");
        expect(dialog.textContent).toContain("Belum ada transaksi pada tanggal ini");
        expect(dialog.textContent).toContain("Rp 0");
      });

      it("accurately targets and focuses exact transaction ID when multiple transactions share category and title", async () => {
        const identicalTransactions: Transaction[] = [
          {
            id: "tx-duplicate-A",
            type: "EXPENSE",
            amount: 50000,
            category: "Kopi",
            description: "Kopi Kenangan Mantan",
            date: "2026-11-15",
            wallet_id: "w-cash",
            wallet_name: "Tunai",
          },
          {
            id: "tx-duplicate-B",
            type: "EXPENSE",
            amount: 50000,
            category: "Kopi",
            description: "Kopi Kenangan Mantan",
            date: "2026-11-15",
            wallet_id: "w-bca",
            wallet_name: "BCA",
          },
        ];

        const { container } = render(
          <FinancialCalendar
            transactions={identicalTransactions}
            initialYear={2026}
            initialMonth={11}
          />
        );

        const cell = container.querySelector('[data-date="2026-11-15"]');
        const pills = cell!.querySelectorAll('[data-slot="event-pill"]');
        expect(pills.length).toBe(2);

        // Click on the second duplicate pill (tx-duplicate-B)
        fireEvent.click(pills[1]);

        await waitFor(() => {
          expect(screen.getByRole("dialog")).toBeDefined();
        });

        const dialog = screen.getByRole("dialog");
        const rows = dialog.querySelectorAll(".border-b, .last\\:border-0");
        expect(rows.length).toBe(2);

        // First row (tx-duplicate-A) should NOT be focused
        expect(rows[0].className).not.toContain("ring-primary/30");
        // Second row (tx-duplicate-B) MUST be focused
        expect(rows[1].className).toContain("ring-primary/30");
        expect(rows[1].className).toContain("bg-primary/10");
      });

      it("formats large transaction amounts and correctly color-codes income vs expense", async () => {
        const diverseTransactions: Transaction[] = [
          {
            id: "tx-huge-income",
            type: "INCOME",
            amount: 125000000,
            category: "Investasi",
            description: "Dividen Saham Tahunan",
            date: "2026-11-25",
            wallet_id: "w-bca",
            wallet_name: "BCA Invest",
          },
          {
            id: "tx-huge-expense",
            type: "EXPENSE",
            amount: 35000000,
            category: "Pajak",
            description: "Pajak Penghasilan PPh 21",
            date: "2026-11-25",
            wallet_id: "w-bca",
            wallet_name: "BCA Invest",
          },
        ];

        const { container } = render(
          <FinancialCalendar
            transactions={diverseTransactions}
            initialYear={2026}
            initialMonth={11}
          />
        );

        const cell = container.querySelector('[data-date="2026-11-25"]');
        expect(cell).not.toBeNull();
        fireEvent.click(cell!);

        await waitFor(() => {
          expect(screen.getByRole("dialog")).toBeDefined();
        });

        const dialog = screen.getByRole("dialog");
        // Full Indonesian Rupiah formatting checks
        expect(dialog.textContent).toContain("+Rp 125.000.000");
        expect(dialog.textContent).toContain("-Rp 35.000.000");
        expect(dialog.textContent).toContain("Pengeluaran: Rp 35.000.000");
        expect(dialog.textContent).toContain("Pemasukan: Rp 125.000.000");
      });
    });
  });
});
