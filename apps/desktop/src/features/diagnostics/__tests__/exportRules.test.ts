// apps/desktop/electron/services/diagnostics/__tests__/exportRules.test.ts

import { describe, expect, it } from "vitest";

import { sanitizeFileName, validateExport } from "../exportRules";

describe("sanitizeFileName", () => {
  it("removes path parts and odd characters", () => {
    expect(sanitizeFileName("../../evil name.md", "md")).toBe("evil name.md");
    expect(sanitizeFileName("a\\b:c*?.json", "json")).toBe("a-b-c.json");
  });

  it("does not double the extension, and always uses the right one", () => {
    expect(sanitizeFileName("report.md", "md")).toBe("report.md");
    expect(sanitizeFileName("report.md", "json")).toBe("report.json");
  });

  it("falls back to a default name", () => {
    expect(sanitizeFileName("", "md")).toBe("pulse-ai-report.md");
    expect(sanitizeFileName("...///", "json")).toBe("pulse-ai-report.json");
  });

  it("keeps the name short", () => {
    expect(sanitizeFileName("x".repeat(500), "md").length).toBeLessThanOrEqual(83);
  });
});

describe("validateExport", () => {
  const good = { kind: "markdown", suggestedName: "r", content: "# hi" };

  it("accepts a good request and picks the extension", () => {
    const check = validateExport(good);
    expect(check).toMatchObject({ ok: true, fileName: "r.md", ext: "md" });
    expect(validateExport({ ...good, kind: "json" })).toMatchObject({ ok: true, ext: "json" });
  });

  it("rejects anything that is not a plain request", () => {
    expect(validateExport(null).ok).toBe(false);
    expect(validateExport("text").ok).toBe(false);
    expect(validateExport({ ...good, kind: "exe" }).ok).toBe(false);
    expect(validateExport({ ...good, content: 5 }).ok).toBe(false);
    expect(validateExport({ ...good, content: "" }).ok).toBe(false);
  });

  it("rejects content that is too large", () => {
    expect(validateExport({ ...good, content: "x".repeat(11) }, 10).ok).toBe(false);
    expect(validateExport({ ...good, content: "x".repeat(10) }, 10).ok).toBe(true);
  });

  it("measures size in bytes, not characters", () => {
    expect(validateExport({ ...good, content: "é".repeat(6) }, 10).ok).toBe(false);
  });

  it("ignores a suggested name that is not text", () => {
    expect(validateExport({ ...good, suggestedName: 42 })).toMatchObject({ ok: true, fileName: "pulse-ai-report.md" });
  });
});