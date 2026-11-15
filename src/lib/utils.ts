export { cn } from "cn";

/**
 * Validates and sanitizes a post-auth redirect target.
 * Only internal relative paths starting with a single '/' are permitted.
 * Blocks open redirects (//, https:, encoded bypasses, etc.), traversal (/../),
 * and redirect loops to auth pages.
 */
export function sanitizeRedirectPath(target: unknown): string {
  if (!target) return "/";

  let raw = "";
  if (typeof target === "string") {
    raw = target.trim();
  } else if (typeof target === "object" && target !== null && !Array.isArray(target)) {
    const loc = target as { pathname?: string; search?: string; hash?: string };
    if (typeof loc.pathname === "string") {
      raw = `${loc.pathname || "/"}${loc.search || ""}${loc.hash || ""}`.trim();
    }
  }

  if (!raw) return "/";

  // Must begin with a single '/' and not '//' (protocol-relative) or '/\'
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return "/";
  }

  // Check for control characters or whitespace in path prefix (e.g. "/ //evil.com")
  const stripControl = (s: string) => {
    let out = "";
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      if (code > 32 && (code < 127 || code > 159)) {
        out += s[i];
      }
    }
    return out;
  };

  const strippedPrefix = stripControl(raw.slice(0, 10));
  if (strippedPrefix.startsWith("//") || strippedPrefix.startsWith("/\\")) {
    return "/";
  }

  // Prevent path traversal or backslash tricks
  if (raw.includes("\\") || raw.includes("/..")) {
    return "/";
  }

  // Prevent URL-encoded bypasses (%2f = /, %5c = \, %2e = .)
  try {
    let decoded = raw;
    for (let i = 0; i < 2; i++) {
      if (decoded.includes("%")) {
        const next = decodeURIComponent(decoded);
        if (next === decoded) break;
        decoded = next;
      }
    }
    const decodedStripped = stripControl(decoded.slice(0, 10));
    if (
      decodedStripped.startsWith("//") ||
      decodedStripped.startsWith("/\\") ||
      decoded.includes("\\") ||
      decoded.includes("/..")
    ) {
      return "/";
    }
  } catch {
    return "/";
  }

  // Extract path portion to prevent redirect loops back to auth pages (case-insensitive and trimmed slashes)
  const pathname = raw.split("?")[0].split("#")[0];
  const normalizedPath = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  if (
    normalizedPath === "/login" ||
    normalizedPath === "/register" ||
    normalizedPath === "/signup" ||
    normalizedPath === "/reset-password" ||
    normalizedPath === "/forgot-password" ||
    normalizedPath === "/auth" ||
    normalizedPath.startsWith("/auth/")
  ) {
    return "/";
  }

  return raw;
}
