"use client";
import { memo, useMemo, useState } from "react";
import { AlertTriangle, ChevronRight, Download, Eye, Search, Sparkles } from "lucide-react";
import { coachFor, grade, mobileScore, type AuditResult, type Severity } from "@/lib/a11y";

const order: Severity[] = ["critical", "serious", "moderate", "minor", "unknown"];

function PremiumDashboard({ result, score, html }: { result: AuditResult; score: number; html: string }) {
  const [query, setQuery] = useState("");
  const [heatmap, setHeatmap] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [selectedFinding, setSelectedFinding] = useState<string | null>(null);
  const [history] = useState<number[]>(() => {
    const saved = JSON.parse(localStorage.getItem("a11yguardian-history") || "[]") as number[];
    const next = [...saved, score].slice(-8);
    localStorage.setItem("a11yguardian-history", JSON.stringify(next));
    return next;
  });

  const findings = useMemo(() => result.findings.filter((finding) => `${finding.help} ${finding.impact}`.toLowerCase().includes(query.toLowerCase())), [query, result.findings]);
  const count = (severity: Severity) => result.findings.filter((finding) => finding.impact === severity).length;
  const preview = useMemo(() => `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><style>html{outline:3px solid ${selectedFinding ? "#2563eb" : "transparent"};outline-offset:-3px}</style></head><body>${html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\son[a-z]+\s*=\s*(["']).*?\1/gi, "")}</body></html>`, [html, selectedFinding]);
  const downloadFix = (item: typeof result.findings[number]) => { const blob = new Blob([item.fix], { type: "text/html" }); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "a11yguardian-suggested-fix.html"; link.click(); URL.revokeObjectURL(link.href); };

  return (
    <section className="mt-8 rounded-[32px] border border-slate-200/80 bg-white/80 p-6 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-emerald-500">Results</p>
          <h2 className="mt-2 text-2xl font-semibold text-slate-950">Page score</h2>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600">The score reflects impact-weighted axe findings plus a mobile-readiness signal.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setHeatmap(!heatmap)} className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
            {heatmap ? "Hide" : "Show"} heatmap
          </button>
          <div className="rounded-full bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-700">{score}/100 · Grade {grade(score)}</div>
        </div>
      </div>

      {heatmap && (
        <div className="mt-5 grid gap-4 rounded-[24px] border border-orange-200 bg-gradient-to-r from-rose-50 via-orange-50 to-amber-50 p-4 text-sm text-slate-700 lg:grid-cols-[1.15fr_.85fr]">
          <div><div className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4 text-orange-500" /> Accessibility heatmap preview</div><p className="mt-1">The preview remains in a script-free sandbox. Choose an issue to focus the inspector.</p><iframe title="Sanitized audited-page preview" sandbox="" srcDoc={preview} className="mt-3 h-64 w-full rounded-xl border border-slate-300 bg-white" /></div>
          <div className="space-y-2"><p className="font-semibold">Issue inspector</p>{findings.slice(0, 6).map((finding, index) => <button key={`${finding.id}-${index}`} type="button" onClick={() => setSelectedFinding(`${finding.id}-${index}`)} className={`block w-full rounded-xl border-l-4 p-3 text-left ${finding.impact === "critical" ? "border-rose-500 bg-rose-50" : finding.impact === "serious" ? "border-orange-500 bg-orange-50" : "border-amber-500 bg-amber-50"} ${selectedFinding === `${finding.id}-${index}` ? "ring-2 ring-indigo-500" : ""}`}><span className="font-semibold">{finding.help}</span><span className="mt-1 block font-mono text-xs">{finding.selector}</span></button>)}</div>
        </div>
      )}

      <div className="mt-6 grid gap-3 md:grid-cols-6">
        {[
          ["Critical", count("critical")],
          ["Serious", count("serious")],
          ["Moderate", count("moderate")],
          ["Minor", count("minor")],
          ["Passed", result.passes],
          ["Mobile", `${mobileScore(html)}%`],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-[20px] border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-950">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="rounded-[24px] border border-slate-200 bg-slate-950 p-5 text-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-cyan-400">Priorities</p>
              <h3 className="mt-2 text-xl font-semibold">What to fix first</h3>
            </div>
            <div className="rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-slate-200">{Math.max(15, findings.length * 12)} min</div>
          </div>
          <div className="mt-5 space-y-3">
            {findings.slice(0, 3).map((finding) => (
              <div key={`${finding.id}-${finding.selector}`} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <p className="text-sm font-semibold">{finding.help}</p>
                <p className="mt-1 text-sm text-slate-400">{coachFor(finding.id).impact}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-3 text-sm text-emerald-200">
            Estimated improvement: +{Math.min(65, findings.length * 8)} points with focused remediation.
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-[24px] border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-semibold text-slate-950">Issues by severity</h3>
                <p className="mt-1 text-sm text-slate-600">{result.passes} automated checks passed. {result.incomplete} need review.</p>
              </div>
              <label className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
                <Search className="h-4 w-4" />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search findings" className="w-24 bg-transparent outline-none" aria-label="Search findings" />
              </label>
            </div>

            {findings.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                No automated violations found. Great start — manual checks still matter.
              </div>
            ) : order.map((impact) => {
              const items = findings.filter((item) => item.impact === impact);
              return items.length ? (
                <div key={impact} className="mt-5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">{impact}</h4>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-sm font-semibold text-slate-700">{items.length}</span>
                  </div>
                  <div className="mt-3 space-y-3">
                    {items.map((item, index) => (
                      <article key={`${item.id}-${index}`} className="rounded-[20px] border border-slate-200 bg-slate-50 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2 py-1 text-[11px] font-bold uppercase tracking-wide ${impact === "critical" ? "bg-rose-100 text-rose-700" : impact === "serious" ? "bg-orange-100 text-orange-700" : impact === "moderate" ? "bg-amber-100 text-amber-700" : "bg-slate-200 text-slate-700"}`}>{impact}</span><span className="rounded-full bg-indigo-100 px-2 py-1 text-[11px] font-bold text-indigo-700">{coachFor(item.id).principle}</span></div>
                            <p className="mt-2 font-semibold text-slate-900">{item.help}</p>
                            <p className="mt-1 text-sm text-slate-600">{item.why}</p>
                            <p className="mt-2 text-sm text-slate-700"><span className="font-semibold">Impact:</span> {coachFor(item.id).impact}</p><p className="mt-1 text-xs text-slate-600"><span className="font-semibold">Personas:</span> Screen reader · Keyboard-only · Low vision · Color-blind · Older adults · Cognitive accessibility</p>
                          </div>
                          <div className="rounded-full bg-slate-200 p-2 text-slate-600">
                            <Eye className="h-4 w-4" />
                          </div>
                        </div>
                        <p className="mt-3 break-all font-mono text-xs text-slate-500">{item.selector}</p>
                        <pre className="mt-3 overflow-x-auto rounded-2xl bg-slate-950 p-3 text-xs text-slate-100"><code>{item.snippet}</code></pre>
                        <div className="mt-3 flex items-center justify-between">
                          <a className="text-sm font-semibold text-cyan-700 underline" href={item.helpUrl} target="_blank" rel="noreferrer">Axe guidance</a>
                            <button type="button" aria-expanded={expanded === `${item.id}-${index}`} onClick={() => setExpanded(expanded === `${item.id}-${index}` ? null : `${item.id}-${index}`)} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-200">
                            {expanded === `${item.id}-${index}` ? "Hide fix" : "Review fix"} <ChevronRight className={`h-4 w-4 transition-transform ${expanded === `${item.id}-${index}` ? "rotate-90" : ""}`} />
                          </button>
                        </div>
                        {expanded === `${item.id}-${index}` && <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3"><p className="text-sm font-semibold text-emerald-900">Auto-fix preview</p><div className="mt-2 grid gap-2 md:grid-cols-2"><div><p className="text-xs font-semibold">Original HTML</p><pre className="overflow-x-auto rounded-xl bg-slate-950 p-3 text-xs text-white"><code>{item.snippet}</code></pre></div><div><p className="text-xs font-semibold">Corrected HTML</p><pre className="overflow-x-auto rounded-xl bg-white p-3 text-xs text-slate-900"><code>{item.fix}</code></pre></div></div><div className="mt-2 flex gap-2"><button type="button" onClick={() => navigator.clipboard.writeText(item.fix)} className="rounded-full bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Copy corrected code</button><button type="button" onClick={() => downloadFix(item)} className="inline-flex items-center gap-1 rounded-full border border-emerald-700 px-3 py-1.5 text-xs font-semibold text-emerald-900"><Download className="h-3 w-3" /> Download fix</button></div></div>}
                      </article>
                    ))}
                  </div>
                </div>
              ) : null;
            })}
          </div>

          <div className="rounded-[24px] border border-slate-200 bg-slate-50 p-5">
            <div className="flex items-center gap-2 text-emerald-600">
              <Sparkles className="h-5 w-5" />
              <h3 className="text-lg font-semibold text-slate-950">Recent score history</h3>
            </div>
            <div className="mt-4 flex items-end gap-2">
              {history.length === 0 ? (
                <p className="text-sm text-slate-600">Scores will appear here as soon as you run an audit.</p>
              ) : history.map((value, index) => (
                <div key={`${value}-${index}`} className="flex-1 rounded-2xl bg-white p-2 text-center shadow-sm">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">{index + 1}</div>
                  <div className="mt-1 text-lg font-semibold text-slate-950">{value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default memo(PremiumDashboard);
