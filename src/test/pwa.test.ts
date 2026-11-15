import { describe, it, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";

describe("PWA Web App Manifest Configuration", () => {
  const viteConfigPath = path.resolve(import.meta.dirname, "../../vite.config.ts");
  const manifestDistPath = path.resolve(import.meta.dirname, "../../dist/manifest.webmanifest");

  it("declares complete Web App Manifest parameters in vite.config.ts", () => {
    expect(fs.existsSync(viteConfigPath)).toBe(true);
    const content = fs.readFileSync(viteConfigPath, "utf-8");

    // Display mode standalone
    expect(content).toMatch(/display:\s*["']standalone["']/);

    // Identity
    expect(content).toMatch(/name:\s*["']Spend["']/);
    expect(content).toMatch(/short_name:\s*["']Spend["']/);

    // Theme and background colors
    expect(content).toMatch(/theme_color:\s*["']#f1f1f1["']/);
    expect(content).toMatch(/background_color:\s*["']#f1f1f1["']/);

    // Scope and start URL
    expect(content).toMatch(/start_url:\s*["']\/["']/);
    expect(content).toMatch(/scope:\s*["']\/["']/);

    // Icons: 192x192 and 512x512 with maskable purpose
    expect(content).toMatch(/sizes:\s*["']192x192["']/);
    expect(content).toMatch(/sizes:\s*["']512x512["']/);
    expect(content).toMatch(/purpose:\s*["']any maskable["']/);
  });

  it("emits compliant W3C manifest in dist/manifest.webmanifest when built", () => {
    if (!fs.existsSync(manifestDistPath)) {
      // If dist hasn't been built yet in this session, skip dist check
      return;
    }

    const manifestRaw = fs.readFileSync(manifestDistPath, "utf-8");
    const manifest = JSON.parse(manifestRaw);

    expect(manifest.name).toBe("Spend");
    expect(manifest.short_name).toBe("Spend");
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.theme_color).toBe("#f1f1f1");
    expect(manifest.background_color).toBe("#f1f1f1");

    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

    const icon192 = manifest.icons.find((i: any) => i.sizes === "192x192");
    expect(icon192).toBeDefined();
    expect(icon192.src).toContain("192");
    expect(icon192.purpose).toBe("any maskable");

    const icon512 = manifest.icons.find((i: any) => i.sizes === "512x512");
    expect(icon512).toBeDefined();
    expect(icon512.src).toContain("512");
    expect(icon512.purpose).toBe("any maskable");
  });
});

describe("PWA HTML Document Shell (index.html)", () => {
  const indexHtmlPath = path.resolve(import.meta.dirname, "../../index.html");

  it("contains essential head meta tags for PWA and mobile devices", () => {
    expect(fs.existsSync(indexHtmlPath)).toBe(true);
    const html = fs.readFileSync(indexHtmlPath, "utf-8");

    // Theme color meta tag
    expect(html).toMatch(/<meta\s+name=["']theme-color["']\s+content=["']#09090b["']/i);

    // Viewport tag with viewport-fit=cover for notched/rounded mobile displays
    expect(html).toMatch(/<meta\s+name=["']viewport["'][^>]*viewport-fit=cover/i);

    // Apple touch icon
    expect(html).toMatch(/<link\s+rel=["']apple-touch-icon["'][^>]*href=["']\/icon-192\.png["']/i);

    // Web manifest link
    expect(html).toMatch(/<link\s+rel=["']manifest["'][^>]*href=["']\/manifest\.webmanifest["']/i);

    // iOS and mobile web app capability tags
    expect(html).toMatch(/<meta\s+name=["']apple-mobile-web-app-capable["']\s+content=["']yes["']/i);
    expect(html).toMatch(/<meta\s+name=["']mobile-web-app-capable["']\s+content=["']yes["']/i);
  });
});

describe("PWA Workbox Precache & Offline Strategy", () => {
  const viteConfigPath = path.resolve(import.meta.dirname, "../../vite.config.ts");
  const swDistPath = path.resolve(import.meta.dirname, "../../dist/sw.js");

  it("configures precaching for fonts (.woff2) and SVG graphics in vite.config.ts", () => {
    const configContent = fs.readFileSync(viteConfigPath, "utf-8");

    // Verifies workbox globPatterns includes woff2 and svg
    expect(configContent).toMatch(/globPatterns:\s*\[[\s\S]*?woff2[\s\S]*?\]/);
    expect(configContent).toMatch(/globPatterns:\s*\[[\s\S]*?svg[\s\S]*?\]/);

    // Verifies SPA navigation fallback is declared
    expect(configContent).toMatch(/navigateFallback:\s*["']\/index\.html["']/);

    // Verifies outdated caches cleanup
    expect(configContent).toMatch(/cleanupOutdatedCaches:\s*true/);

    // Verifies includeAssets includes svg and png icons
    expect(configContent).toMatch(/includeAssets:\s*\[[\s\S]*?favicon\.svg[\s\S]*?\]/);
  });

  it("verifies compiled service worker includes font and SVG precache routes", () => {
    if (!fs.existsSync(swDistPath)) {
      return;
    }

    const swContent = fs.readFileSync(swDistPath, "utf-8");

    // Confirms precache list in dist/sw.js contains woff2 and svg
    expect(swContent).toMatch(/\.woff2/);
    expect(swContent).toMatch(/favicon\.svg/);
    expect(swContent).toMatch(/icons\.svg/);

    // Confirms NavigationRoute fallback handler is registered
    expect(swContent).toMatch(/NavigationRoute/);
    expect(swContent).toMatch(/createHandlerBoundToURL/);
  });
});
