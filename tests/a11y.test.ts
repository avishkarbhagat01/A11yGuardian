// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { findMissingAlts, markdownReport, scoreAudit, suggestAltText, type AuditResult } from "../lib/a11y";

describe("A11yGuardian helpers", () => {
  it("weights severe findings more heavily in the score", () => {
    expect(scoreAudit([{ impact: "critical" }], 0)).toBe(82);
    expect(scoreAudit([{ impact: "minor" }], 0)).toBe(98);
  });
  it("creates a useful deterministic image draft", () => {
    expect(suggestAltText("/images/community-market.jpg", "Spring festival")).toContain("Community market");
    expect(findMissingAlts('<img src="local-baker.png"><img src="ok.png" alt="Baker">')).toHaveLength(1);
  });
  it("formats a readable Markdown report", () => {
    const audit: AuditResult = { passes: 3, incomplete: 0, timestamp: "today", findings: [{ id: "image-alt", impact: "critical", help: "Images must have alternate text", helpUrl: "https://example.test", selector: "img", snippet: "<img src=\"x.png\">", why: "Text alternative needed", fix: "<img alt=\"Description\">" }] };
    const report = markdownReport(audit, 82, [{ index: 0, src: "x.png", alt: "Example image" }]);
    expect(report).toContain("# A11yGuardian accessibility report");
    expect(report).toContain("Critical (1)");
    expect(report).toContain("AI-suggested — verify");
  });
});
