import { describe, it, expect, afterEach, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n";
import { supabase } from "@/lib/supabase";
import { fakeSupabase } from "@/test/fakeSupabase";
import { useThemeStore, BACKGROUND_STORAGE_KEY } from "@/stores/themeStore";
import { ThemeDialog } from "../components/theme-dialog";
import { DEFAULT_BACKGROUND, backgroundCss } from "../query/theme-presets";

afterEach(() => cleanup());

function renderDialog() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider initialLocale="id">
        <ThemeDialog open onOpenChange={() => {}} />
      </I18nProvider>
    </QueryClientProvider>
  );
}

const savedBackground = () => fakeSupabase.tables.app_settings.find((r) => r.key === "background")?.value;

describe("backgroundCss", () => {
  it("a preset has its own light and dark colours", () => {
    const light = backgroundCss({ type: "preset", id: "sunset" }, false);
    const dark = backgroundCss({ type: "preset", id: "sunset" }, true);
    expect(light).not.toBe(dark);
    expect(light).toContain("radial-gradient");
  });

  it("an image gets a veil that follows the colour scheme", () => {
    const img = { type: "image" as const, url: "https://x.test/a b.png", path: "a.png" };
    expect(backgroundCss(img, false)).toContain("rgba(255,255,255");
    expect(backgroundCss(img, true)).toContain("rgba(0,0,0");
    expect(backgroundCss(img, false)).toContain("a%20b.png");
  });
});

describe("ThemeDialog", () => {
  beforeEach(() => {
    window.localStorage.removeItem(BACKGROUND_STORAGE_KEY);
    useThemeStore.getState().setBackground(DEFAULT_BACKGROUND);
  });

  it("choosing a preset applies it at once, sets --app-bg and saves it", async () => {
    renderDialog();
    fireEvent.click(await screen.findByLabelText("Senja"));
    expect(useThemeStore.getState().background).toEqual({ type: "preset", id: "sunset" });
    expect(document.documentElement.style.getPropertyValue("--app-bg")).toContain("radial-gradient");
    await waitFor(() => expect(savedBackground()).toEqual({ type: "preset", id: "sunset" }));
  });

  it("switching colour mode repaints the same preset with its dark colours", async () => {
    useThemeStore.getState().setMode("light");
    const light = document.documentElement.style.getPropertyValue("--app-bg");
    useThemeStore.getState().setMode("dark");
    expect(document.documentElement.style.getPropertyValue("--app-bg")).not.toBe(light);
    useThemeStore.getState().setMode("light");
  });

  it("uploading a picture stores it in Supabase Storage, then uses and saves its public URL", async () => {
    const calls: string[] = [];
    const bucket = {
      upload: async (path: string) => (calls.push(`upload:${path}`), { error: null }),
      getPublicUrl: (path: string) => ({ data: { publicUrl: `https://files.test/backgrounds/${path}` } }),
      remove: async (paths: string[]) => (calls.push(`remove:${paths[0]}`), { error: null }),
    };
    const fromSpy = spyOn(supabase.storage, "from").mockImplementation(((name: string) => {
      calls.push(`bucket:${name}`);
      return bucket;
    }) as any);

    renderDialog();
    const input = (await screen.findByTestId("theme-image-input")) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "me.png", { type: "image/png" })] } });

    await waitFor(() => expect(useThemeStore.getState().background.type).toBe("image"));
    const bg = useThemeStore.getState().background as { url: string; path: string };
    expect(bg.url).toBe(`https://files.test/backgrounds/${bg.path}`);
    expect(calls[0]).toBe("bucket:backgrounds");
    expect(calls.some((c) => c === `upload:${bg.path}`)).toBe(true);
    await waitFor(() => expect(savedBackground()).toEqual({ type: "image", url: bg.url, path: bg.path }));
    expect(await screen.findByTestId("theme-image-preview")).toBeDefined();

    // picking a preset afterwards drops the old upload from storage
    fireEvent.click(screen.getByLabelText("Laut"));
    await waitFor(() => expect(calls).toContain(`remove:${bg.path}`));
    fromSpy.mockRestore();
  });

  it("rejects a non-image and a file over 5 MB without touching storage", async () => {
    const fromSpy = spyOn(supabase.storage, "from");
    renderDialog();
    const input = (await screen.findByTestId("theme-image-input")) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "a.pdf", { type: "application/pdf" })] } });
    expect(await screen.findByText("Pilih file gambar.")).toBeDefined();
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [big] } });
    expect(await screen.findByText("Gambar lebih dari 5 MB.")).toBeDefined();
    expect(fromSpy).not.toHaveBeenCalled();
    expect(useThemeStore.getState().background).toEqual(DEFAULT_BACKGROUND);
    fromSpy.mockRestore();
  });
});
