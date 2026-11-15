import { describe, it, expect } from "bun:test";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { I18nProvider } from "@/i18n";
import { ConfirmProvider, useConfirm } from "@/components/confirm-provider";

function Probe({ onResult }: { onResult: (ok: boolean) => void }) {
  const confirm = useConfirm();
  return <button onClick={async () => onResult(await confirm("Hapus item ini?"))}>ask</button>;
}

function setup() {
  const results: boolean[] = [];
  render(
    <I18nProvider initialLocale="id">
      <ConfirmProvider>
        <Probe onResult={(ok) => results.push(ok)} />
      </ConfirmProvider>
    </I18nProvider>
  );
  return results;
}

describe("ConfirmProvider (shadcn AlertDialog)", () => {
  it("shows the message and resolves true on the destructive button", async () => {
    const results = setup();
    fireEvent.click(screen.getByText("ask"));
    expect(await screen.findByText("Hapus item ini?")).toBeTruthy();
    fireEvent.click(screen.getByText("Hapus"));
    await waitFor(() => expect(results).toEqual([true]));
  });

  it("resolves false on cancel", async () => {
    const results = setup();
    fireEvent.click(screen.getByText("ask"));
    fireEvent.click(await screen.findByText("Batal"));
    await waitFor(() => expect(results).toEqual([false]));
  });
});
