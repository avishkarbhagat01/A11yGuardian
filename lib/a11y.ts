export type Severity = "critical" | "serious" | "moderate" | "minor" | "unknown";
export type Finding = { id: string; impact: Severity; help: string; helpUrl: string; selector: string; snippet: string; why: string; fix: string };
export type AuditResult = { findings: Finding[]; passes: number; incomplete: number; timestamp: string };
export type AltSuggestion = { index: number; src: string; alt: string };
export type Coach = { principle: string; affected: string[]; steps: string[]; impact: string };

const explanations: Record<string, string> = {
  "image-alt": "People using screen readers need a text alternative to understand what the image contributes.",
  "label": "A visible or programmatic label tells people what information this form control needs.",
  "color-contrast": "Low contrast can make text hard to read for people with low vision or in bright light.",
  "heading-order": "Headings should follow a logical outline so assistive technology users can navigate the page.",
  "button-name": "Buttons need an accessible name so their purpose is announced.",
  "link-name": "Links need meaningful text so their destination is clear out of context.",
  "html-has-lang": "The page language lets screen readers choose correct pronunciation rules."
};

export function plainEnglish(id: string, fallback: string) { return explanations[id] ?? fallback; }
export function coachFor(id: string): Coach {
  const common: Coach = { principle: "Perceivable and understandable", affected: ["Screen reader users", "Keyboard users", "Low-vision users"], impact: "This barrier can prevent people from completing the same task independently.", steps: ["Locate the affected element.", "Apply the suggested semantic change.", "Test with keyboard and a screen reader."] };
  if (id === "image-alt") return { principle: "WCAG 1.1.1 · Perceivable", affected: ["Screen reader users", "Cognitive accessibility"], impact: "Meaningful images are announced as an unhelpful filename or not at all.", steps: ["Decide whether the image is decorative.", "Write a concise description of its purpose.", "Use empty alt text only for decoration."] };
  if (id === "color-contrast") return { principle: "WCAG 1.4.3 · Perceivable", affected: ["Low-vision users", "Color-blind users", "Elderly users"], impact: "Text may disappear in bright light or be too faint to read.", steps: ["Keep normal text at 4.5:1 contrast.", "Check large text at 3:1.", "Do not convey meaning by color alone."] };
  if (id === "label") return { principle: "WCAG 1.3.1 · Perceivable", affected: ["Screen reader users", "Cognitive accessibility", "Keyboard users"], impact: "People cannot tell which information a form field requires.", steps: ["Add a visible label.", "Match its htmlFor to the input id.", "Keep placeholder text as a hint only."] };
  return common;
}

export function grade(score: number) { return score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F"; }
export function mobileScore(html: string) { let value = 65; if (/meta[^>]+name=["']viewport/i.test(html)) value += 15; if (/(<button|<a[\s>]|<input)/i.test(html)) value += 10; if (/font-size/i.test(html)) value += 5; return Math.min(100, value); }
export function correctedMarkup(id: string, snippet: string) {
  if (id === "image-alt") return snippet.replace(/<img([^>]*?)(?:\s+alt=(?:"[^"]*"|'[^']*'|[^\s>]+))?\s*\/?>/i, '<img$1 alt="Describe the meaningful content">');
  if (id === "label") return `<label for="field">Clear field label</label>\n${snippet.replace(/<input/i, '<input id="field"')}`;
  if (id === "button-name") return snippet.replace(/<button([^>]*)>\s*<\/button>/i, '<button$1>Clear action</button>');
  if (id === "link-name") return snippet.replace(/<a([^>]*)>\s*<\/a>/i, '<a$1>Descriptive destination</a>');
  if (id === "html-has-lang") return '<html lang="en">';
  if (id === "heading-order") return "Use one <h1>, then increase levels one at a time: <h2>, <h3>, and so on.";
  if (id === "color-contrast") return "Choose foreground and background colors with at least 4.5:1 contrast for normal text (3:1 for large text).";
  return "Review the element and follow the linked axe guidance to correct it.";
}

export function scoreAudit(findings: Pick<Finding, "impact">[], passes = 0) {
  const penalty: Record<Severity, number> = { critical: 18, serious: 10, moderate: 5, minor: 2, unknown: 3 };
  const raw = findings.reduce((total, finding) => total + penalty[finding.impact], 0);
  return Math.max(0, Math.min(100, 100 - raw + Math.min(5, Math.floor(passes / 10))));
}

export function suggestAltText(src: string, context = "") {
  const filename = decodeURIComponent(src.split("/").pop()?.split("?")[0] || "image").replace(/[-_]+/g, " ").replace(/\.[a-z0-9]+$/i, "").trim();
  const cleanContext = context.replace(/\s+/g, " ").trim().slice(0, 90);
  if (filename && filename !== "image") return `${filename.charAt(0).toUpperCase() + filename.slice(1)}${cleanContext ? ` — ${cleanContext}` : ""}`.slice(0, 125);
  return cleanContext ? `Image related to ${cleanContext}` : "Describe this image's meaningful content";
}

export function findMissingAlts(html: string): AltSuggestion[] {
  const document = new DOMParser().parseFromString(html, "text/html");
  return [...document.images].filter((image) => !image.hasAttribute("alt")).map((image, index) => ({ index, src: image.getAttribute("src") || "image", alt: suggestAltText(image.getAttribute("src") || "", image.closest("figure")?.textContent || image.parentElement?.textContent || "") }));
}

export function markdownReport(result: AuditResult, score: number, alts: AltSuggestion[]) {
  const groups = ["critical", "serious", "moderate", "minor", "unknown"] as Severity[];
  const body = groups.map((impact) => {
    const items = result.findings.filter((item) => item.impact === impact);
    if (!items.length) return "";
    return `## ${impact[0].toUpperCase() + impact.slice(1)} (${items.length})\n\n${items.map((item) => `### ${item.help}\n- **Element:** \`${item.selector}\`\n- **Why:** ${item.why}\n- **Suggested fix:**\n\`\`\`html\n${item.fix}\n\`\`\``).join("\n\n")}`;
  }).filter(Boolean).join("\n\n");
  const altSection = alts.length ? `\n\n## Image alt-text drafts\n\n${alts.map((alt) => `- \`${alt.src}\`: ${alt.alt} _(AI-suggested — verify)_`).join("\n")}` : "";
  return `# A11yGuardian accessibility report\n\n**Score:** ${score}/100  \n**Generated:** ${result.timestamp}\n\n${body || "No axe violations were found."}${altSection}\n\n---\nGenerated locally by A11yGuardian using axe-core.`;
}
