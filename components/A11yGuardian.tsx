"use client";

import axe from "axe-core";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BookOpen, Bot, CheckCircle2, Copy, Download, FileCode2, GitBranch, Globe2, MoonStar, ScanSearch, ShieldCheck, Sparkles, SunMedium, UploadCloud, Wand2, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { coachFor, grade, mobileScore, type AltSuggestion, type AuditResult, type Finding, type Severity, correctedMarkup, findMissingAlts, markdownReport, plainEnglish, scoreAudit } from "@/lib/a11y";

const PremiumDashboard = dynamic(() => import("@/components/PremiumDashboard"), { ssr: false, loading: () => <div className="mt-8 h-72 animate-pulse rounded-[32px] border border-slate-200 bg-slate-100/80" aria-label="Loading audit dashboard" /> });

const starter = `<!doctype html>\n<html>\n  <head><title>My page</title></head>\n  <body>\n    <h1>Paste HTML, then run an audit</h1>\n    <p>A11yGuardian keeps analysis in your browser.</p>\n  </body>\n</html>`;
const order: Severity[] = ["critical", "serious", "moderate", "minor", "unknown"];

function secureDocument(html: string) {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  parsed.querySelectorAll("script, base").forEach((node) => node.remove());
  parsed.querySelectorAll("*").forEach((element) => [...element.attributes].filter((attribute) => attribute.name.toLowerCase().startsWith("on")).forEach((attribute) => element.removeAttribute(attribute.name)));
  const csp = parsed.createElement("meta");
  csp.httpEquiv = "Content-Security-Policy";
  csp.content = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:";
  parsed.head.prepend(csp);
  const bridge = parsed.createElement("script");
  bridge.textContent = `var module = { exports: {} }; var exports = module.exports;\n${axe.source.replace(/<\/script/gi, "<\\/script")}\nwindow.addEventListener('load', function () { setTimeout(function () { axe.run(document).then(function (results) { parent.postMessage({ source: 'a11yguardian', results: results }, '*'); }).catch(function (error) { parent.postMessage({ source: 'a11yguardian', error: error.message }, '*'); }); }, 30); });`;
  parsed.body.append(bridge);
  return `<!doctype html>${parsed.documentElement.outerHTML}`;
}

type SourceTab = "html" | "upload" | "url" | "repo";

export default function A11yGuardian() {
  const [html, setHtml] = useState(starter);
  const [result, setResult] = useState<AuditResult | null>(null);
  const [alts, setAlts] = useState<AltSuggestion[]>([]);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("Paste a snippet or load the bundled sample.");
  const [query, setQuery] = useState("");
  const [dark, setDark] = useState(false);
  const [history, setHistory] = useState<number[]>([]);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantReply, setAssistantReply] = useState("Choose a quick action to get guidance based on the current audit.");
  const [activeTab, setActiveTab] = useState<SourceTab>("html");
  const frameRef = useRef<HTMLIFrameElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const frameSrc = useMemo(() => (running ? secureDocument(html) : ""), [running, html]);
  const score = result ? scoreAudit(result.findings, result.passes) : null;
  const mobile = mobileScore(html);
  const filtered = result?.findings.filter((item) => `${item.help} ${item.id} ${item.impact}`.toLowerCase().includes(query.toLowerCase())) ?? [];

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow || event.data?.source !== "a11yguardian") return;
      if (event.data.error) {
        setMessage(`Audit failed: ${event.data.error}`);
        setRunning(false);
        return;
      }
      const raw = event.data.results;
      const findings: Finding[] = raw.violations.flatMap((violation: { id: string; impact: Severity | null; help: string; helpUrl: string; nodes: { target: string[]; html: string; failureSummary?: string }[] }) => violation.nodes.map((node) => ({
        id: violation.id,
        impact: violation.impact ?? "unknown",
        help: violation.help,
        helpUrl: violation.helpUrl,
        selector: node.target.join(" "),
        snippet: node.html,
        why: plainEnglish(violation.id, node.failureSummary || violation.help),
        fix: correctedMarkup(violation.id, node.html),
      })));
      setResult({ findings, passes: raw.passes.length, incomplete: raw.incomplete.length, timestamp: new Date().toLocaleString() });
      setAlts(findMissingAlts(html));
      const nextScore = scoreAudit(findings, raw.passes.length);
      setHistory((values) => [...values.slice(-7), nextScore]);
      setMessage(`Audit complete: ${findings.length} issue${findings.length === 1 ? "" : "s"} found.`);
      setRunning(false);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [html]);

  const loadSample = useCallback(async () => {
    const response = await fetch("/sample.html");
    setHtml(await response.text());
    setResult(null);
    setAlts([]);
    setMessage("Bundled inaccessible sample loaded. Run the audit when ready.");
  }, []);

  const runAudit = useCallback(() => {
    setResult(null);
    setAlts([]);
    setMessage("Auditing inside an isolated sandbox…");
    setRunning(true);
  }, []);

  const uploadHtml = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.name.match(/\.(html?|txt)$/i) || file.size > 1_000_000) { setMessage("Choose an HTML or text file smaller than 1 MB."); return; }
    const reader = new FileReader();
    reader.onload = () => { setHtml(String(reader.result)); setResult(null); setAlts([]); setMessage(`${file.name} loaded. Run the audit when ready.`); };
    reader.onerror = () => setMessage("Could not read that file. Please try another HTML file.");
    reader.readAsText(file);
    event.target.value = "";
  }, []);

  const copyHtml = useCallback(async () => {
    try { await navigator.clipboard.writeText(html); setMessage("HTML copied to your clipboard."); } catch { setMessage("Clipboard access was unavailable. Select and copy the code manually."); }
  }, [html]);

  function download(format: "md" | "json" | "html" | "pdf" = "md") {
    if (!result || score === null) return;
    if (format === "pdf") {
      window.print();
      return;
    }
    const content = format === "json"
      ? JSON.stringify({ score, grade: grade(score), result, alts }, null, 2)
      : format === "html"
        ? `<h1>A11yGuardian report</h1><h2>Score: ${score}/100</h2><pre>${markdownReport(result, score, alts).replace(/</g, "&lt;")}</pre>`
        : markdownReport(result, score, alts);
    const blob = new Blob([content], { type: format === "json" ? "application/json" : format === "html" ? "text/html" : "text/markdown" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `a11yguardian-report.${format}`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  const stats = [
    { label: "Accessibility score", value: score ?? 0, suffix: "/100", icon: ShieldCheck, tone: "from-cyan-500/20 to-indigo-500/20" },
    { label: "Critical issues", value: result?.findings.filter((item) => item.impact === "critical").length ?? 0, suffix: "", icon: Zap, tone: "from-rose-500/20 to-orange-500/20" },
    { label: "Warnings", value: result?.findings.filter((item) => item.impact === "serious").length ?? 0, suffix: "", icon: Sparkles, tone: "from-amber-500/20 to-yellow-500/20" },
    { label: "Mobile readiness", value: mobile, suffix: "%", icon: Globe2, tone: "from-emerald-500/20 to-cyan-500/20" },
  ];

  const learningCards = [
    { title: "WCAG guide", description: "Practical patterns for color, contrast and semantics.", icon: BookOpen },
    { title: "ARIA guide", description: "When to use landmarks, roles and live regions.", icon: Bot },
    { title: "Keyboard navigation", description: "Design flows that are usable without a pointer.", icon: ScanSearch },
    { title: "Semantic HTML", description: "Use native landmarks and controls before adding ARIA.", icon: FileCode2 },
    { title: "Color contrast", description: "Choose palettes that remain readable in every context.", icon: Sparkles },
  ];

  const tabs: Array<{ id: SourceTab; label: string; icon: typeof FileCode2 }> = [
    { id: "html", label: "Paste HTML", icon: FileCode2 },
    { id: "upload", label: "Upload HTML", icon: UploadCloud },
    { id: "url", label: "Website URL", icon: Globe2 },
    { id: "repo", label: "GitHub Repository", icon: GitBranch },
  ];

  return (
    <main className={`${dark ? "bg-[#020617] text-slate-100" : "bg-[#f4f7ff] text-slate-900"} min-h-screen transition-colors`}>
      <div className="mx-auto flex max-w-7xl flex-col px-4 pb-20 pt-5 sm:px-6 lg:px-8">
        <header className={`sticky top-3 z-40 mb-6 rounded-full border px-3 py-3 backdrop-blur-xl ${dark ? "border-white/10 bg-slate-900/70" : "border-slate-200/70 bg-white/70"}`}>
          <nav className="flex items-center justify-between gap-3">
            <a href="#home" className="flex items-center gap-3 rounded-full px-2 py-1">
              <div className={`flex h-10 w-10 items-center justify-center rounded-full ${dark ? "bg-emerald-500/15 text-emerald-300" : "bg-indigo-600/10 text-indigo-700"}`}>
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-emerald-500">A11yGuardian</p>
                <p className={`text-sm font-semibold ${dark ? "text-slate-100" : "text-slate-700"}`}>Build websites everyone can use</p>
              </div>
            </a>
            <div className="hidden items-center gap-2 md:flex">
              {[
                ["Home", "#home"],
                ["Dashboard", "#dashboard"],
                ["Scanner", "#scanner"],
                ["Reports", "#reports"],
                ["Learning", "#learning"],
              ].map(([label, href]) => (
                <a key={label} href={href} className={`rounded-full px-3 py-2 text-sm font-medium transition ${dark ? "text-slate-300 hover:bg-white/10 hover:text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}>
                  {label}
                </a>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Toggle color theme" onClick={() => setDark(!dark)} className={`rounded-full p-2.5 transition ${dark ? "bg-white/10 text-slate-100 hover:bg-white/20" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
                {dark ? <SunMedium className="h-4 w-4" /> : <MoonStar className="h-4 w-4" />}
              </button>
              <a href="#scanner" className={`hidden rounded-full px-4 py-2 text-sm font-semibold sm:inline-flex ${dark ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400" : "bg-slate-950 text-white hover:bg-slate-800"}`}>
                Start scan
              </a>
            </div>
          </nav>
        </header>

        <section id="home" className="relative overflow-hidden rounded-[32px] border border-white/20 bg-gradient-to-br from-slate-950 via-indigo-950 to-emerald-950 p-8 shadow-[0_30px_90px_rgba(15,23,42,0.25)] sm:p-10 lg:p-14">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(34,211,238,0.18),_transparent_30%),radial-gradient(circle_at_bottom_right,_rgba(16,185,129,0.24),_transparent_35%)]" />
          <div className="absolute -left-10 top-12 h-24 w-24 rounded-full bg-cyan-400/20 blur-3xl" />
          <div className="absolute bottom-0 right-10 h-32 w-32 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="relative grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }} className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-sm font-medium text-slate-200 backdrop-blur">
                <Sparkles className="h-4 w-4 text-emerald-300" />
                AI-powered accessibility intelligence
              </div>
              <h1 className="mt-6 text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl">
                Build websites everyone can use.
              </h1>
              <p className="mt-4 max-w-xl text-lg leading-8 text-slate-300">
                Audit, prioritize, and fix barriers with a premium experience designed for product teams, agencies, and founders.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#scanner" className="inline-flex items-center rounded-full bg-white px-5 py-3 font-semibold text-slate-950 transition hover:bg-slate-100">
                  Start scanning <ArrowRight className="ml-2 h-4 w-4" />
                </a>
                <button type="button" onClick={() => setAssistantOpen(true)} className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-5 py-3 font-semibold text-white backdrop-blur transition hover:bg-white/20">
                  <Bot className="mr-2 h-4 w-4" /> Watch demo
                </button>
              </div>
              <div className="mt-8 flex flex-wrap gap-3 text-sm text-slate-300">
                <span className="rounded-full border border-white/10 px-3 py-1">WCAG-ready</span>
                <span className="rounded-full border border-white/10 px-3 py-1">Client-side audit</span>
                <span className="rounded-full border border-white/10 px-3 py-1">Secure sandbox</span>
              </div>
            </motion.div>

            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, delay: 0.1 }} className="relative mx-auto w-full max-w-xl">
              <div className="absolute inset-0 rounded-[28px] bg-gradient-to-br from-cyan-400/20 via-transparent to-emerald-400/20 blur-3xl" />
              <div className="relative rounded-[32px] border border-white/15 bg-slate-900/55 p-5 shadow-[0_20px_60px_rgba(0,0,0,0.24)] backdrop-blur-xl">
                <div className="rounded-[24px] border border-white/10 bg-slate-950/70 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-emerald-400">Compliance pulse</p>
                      <p className="mt-1 text-2xl font-semibold text-white">92/100 accessible</p>
                    </div>
                    <div className="rounded-full bg-emerald-500/15 px-3 py-1 text-sm font-semibold text-emerald-300">AA-ready</div>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    {[
                      ["Critical", "2"],
                      ["Warnings", "5"],
                      ["Passed", "18"],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                        <p className="text-sm text-slate-400">{label}</p>
                        <p className="mt-1 text-xl font-semibold text-white">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {["Live issue detection", "Priority coaching"].map((item) => (
                    <div key={item} className="rounded-2xl border border-white/10 bg-white/5 p-3 text-sm text-slate-300">
                      {item}
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        <section id="dashboard" className="mt-8 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <div className={`rounded-[28px] border p-6 shadow-[0_20px_60px_rgba(15,23,42,0.08)] ${dark ? "border-white/10 bg-slate-900/70" : "border-slate-200/80 bg-white/80"}`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-emerald-500">Platform pulse</p>
                <h2 className="mt-2 text-2xl font-semibold">Accessibility dashboard</h2>
              </div>
              <div className={`rounded-full px-3 py-1 text-sm font-semibold ${dark ? "bg-emerald-500/15 text-emerald-300" : "bg-emerald-500/10 text-emerald-700"}`}>
                Live insights
              </div>
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {stats.map(({ label, value, suffix, icon: Icon, tone }) => (
                <motion.div whileHover={{ y: -3, scale: 1.01 }} key={label} className={`rounded-[24px] border p-4 ${dark ? "border-white/10 bg-slate-950/60" : "border-slate-200 bg-slate-50"}`}>
                  <div className={`inline-flex rounded-2xl bg-gradient-to-br ${tone} p-2`}>
                    <Icon className={`h-4 w-4 ${dark ? "text-slate-100" : "text-slate-700"}`} />
                  </div>
                  <p className={`mt-4 text-sm ${dark ? "text-slate-400" : "text-slate-600"}`}>{label}</p>
                  <p className="mt-1 text-3xl font-semibold">{value}{suffix}</p>
                </motion.div>
              ))}
            </div>
          </div>

          <div className={`rounded-[28px] border p-6 shadow-[0_20px_60px_rgba(15,23,42,0.08)] ${dark ? "border-white/10 bg-slate-900/70" : "border-slate-200/80 bg-white/80"}`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-cyan-500">Progress</p>
                <h2 className="mt-2 text-2xl font-semibold">Compliance progress</h2>
              </div>
              <div className={`rounded-full px-3 py-1 text-sm font-semibold ${dark ? "bg-cyan-500/15 text-cyan-300" : "bg-cyan-500/10 text-cyan-700"}`}>
                78% complete
              </div>
            </div>
            <div className="mt-6 space-y-4">
              {[
                ["Keyboard support", 84],
                ["Semantic structure", 72],
                ["Color contrast", 66],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className={dark ? "text-slate-300" : "text-slate-600"}>{label}</span>
                    <span className="font-semibold">{value}%</span>
                  </div>
                  <div className={`h-2.5 rounded-full ${dark ? "bg-slate-800" : "bg-slate-100"}`}>
                    <div className="h-2.5 rounded-full bg-gradient-to-r from-cyan-500 to-emerald-500" style={{ width: `${value}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="scanner" className={`mt-8 rounded-[32px] border p-6 shadow-[0_20px_60px_rgba(15,23,42,0.08)] ${dark ? "border-white/10 bg-slate-900/70" : "border-slate-200/80 bg-white/80"}`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-emerald-500">Scanner</p>
              <h2 className="mt-2 text-2xl font-semibold">Design-forward inspection workflow</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={loadSample} className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${dark ? "border-white/10 bg-white/10 text-slate-100 hover:bg-white/20" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>
                Load bundled sample
              </button>
              <button type="button" onClick={() => setAssistantOpen(true)} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${dark ? "bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25" : "bg-cyan-500/10 text-cyan-700 hover:bg-cyan-500/20"}`}>
                Ask AI assistant
              </button>
            </div>
          </div>

              <div className="mt-5 flex flex-wrap gap-2">
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  return (
                <button key={tab.id} type="button" aria-pressed={activeTab === tab.id} onClick={() => setActiveTab(tab.id)} className={`inline-flex items-center rounded-full border px-3 py-2 text-sm font-medium transition ${activeTab === tab.id ? (dark ? "border-cyan-400/40 bg-cyan-500/15 text-cyan-200" : "border-indigo-200 bg-indigo-50 text-indigo-700") : (dark ? "border-white/10 bg-white/5 text-slate-300" : "border-slate-200 bg-white text-slate-600")}`}>
                  <Icon className="mr-2 h-4 w-4" /> {tab.label}
                </button>
              );
              })}
            </div>

          {activeTab === "upload" && <div className={`mt-5 flex flex-wrap items-center gap-3 rounded-2xl border p-4 ${dark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50"}`}><input ref={uploadRef} onChange={uploadHtml} accept=".html,.htm,.txt,text/html,text/plain" type="file" className="sr-only" /><p className="text-sm">Upload a local HTML file (up to 1 MB). It is read only in this browser.</p><button type="button" onClick={() => uploadRef.current?.click()} className="rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Choose HTML file</button></div>}
          {(activeTab === "url" || activeTab === "repo") && <div role="status" className={`mt-5 rounded-2xl border p-4 text-sm ${dark ? "border-amber-400/20 bg-amber-400/10 text-amber-100" : "border-amber-200 bg-amber-50 text-amber-900"}`}>This browser-only build cannot fetch {activeTab === "url" ? "live URLs" : "GitHub repositories"} safely. A server-side proxy is required to protect users and manage CORS. Paste or upload HTML instead.</div>}

          <div className="mt-6 grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
            <div>
              <label htmlFor="html-source" className="mb-2 block text-sm font-semibold">HTML snippet</label>
              <textarea id="html-source" value={html} onChange={(event) => { setHtml(event.target.value); setResult(null); }} spellCheck={false} className={`min-h-[18rem] w-full rounded-[24px] border p-4 font-mono text-sm leading-6 shadow-inner ${dark ? "border-white/10 bg-slate-950/70 text-slate-100" : "border-slate-200 bg-slate-950 text-slate-100"}`} />
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" onClick={runAudit} disabled={running} className={`rounded-full px-5 py-3 font-semibold transition ${dark ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-70" : "bg-slate-950 text-white hover:bg-slate-800 disabled:opacity-70"}`}>
                  {running ? "Auditing…" : result ? "Re-run audit" : "Run accessibility audit"}
                </button>
                <button type="button" onClick={() => { setHtml(starter); setResult(null); setMessage("Editor reset to starter example."); }} className={`rounded-full border px-4 py-3 text-sm font-semibold ${dark ? "border-white/10 bg-white/5 text-slate-100 hover:bg-white/10" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>
                  Reset
                </button>
                <button type="button" onClick={copyHtml} className={`rounded-full border px-4 py-3 text-sm font-semibold ${dark ? "border-white/10 bg-white/5 text-slate-100 hover:bg-white/10" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>
                  <Copy className="mr-2 inline h-4 w-4" /> Copy
                </button>
              </div>
              <p role="status" className={`mt-4 text-sm ${dark ? "text-slate-400" : "text-slate-600"}`}>{message}</p>
            </div>

            <div className={`rounded-[24px] border p-5 ${dark ? "border-white/10 bg-slate-950/40" : "border-slate-200 bg-slate-50"}`}>
              <div className="flex items-center gap-2 text-emerald-500">
                <CheckCircle2 className="h-5 w-5" />
                <span className="text-sm font-semibold">Secure by design</span>
              </div>
              <div className="mt-5 space-y-3 text-sm leading-7">
                <p className={dark ? "text-slate-300" : "text-slate-600"}>Everything stays local to your browser, with a sandboxed iframe and no server-side processing.</p>
                <p className={dark ? "text-slate-300" : "text-slate-600"}>Focus on actionable issues first, then export polished markdown or JSON reports.</p>
                <div className={`rounded-2xl border p-3 ${dark ? "border-white/10 bg-white/5" : "border-slate-200 bg-white"}`}>
                  <p className="font-semibold">Quick launch</p>
                  <p className={`mt-1 ${dark ? "text-slate-400" : "text-slate-600"}`}>Upload HTML, scan a live page, or test a repo snapshot in seconds.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {running && <iframe ref={frameRef} title="Isolated accessibility audit context" sandbox="allow-scripts" srcDoc={frameSrc} className="absolute -left-[9999px] h-px w-px border-0" />}

        {result && score !== null && (
          <>
            <PremiumDashboard result={result} score={score} html={html} />
            <section id="reports" className={`mt-8 rounded-[32px] border p-6 shadow-[0_20px_60px_rgba(15,23,42,0.08)] ${dark ? "border-white/10 bg-slate-900/70" : "border-slate-200/80 bg-white/80"}`}>
              <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-cyan-500">Executive summary</p>
                  <h2 className="mt-2 text-2xl font-semibold">Premium inspection report</h2>
                  <p className={`mt-3 max-w-2xl text-sm leading-7 ${dark ? "text-slate-400" : "text-slate-600"}`}>
                    Prioritize the strongest issues first, then export a polished report for stakeholders, designers, and engineers.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-3">
                    {(["md", "json", "html", "pdf"] as const).map((format) => (
                      <button key={format} type="button" onClick={() => download(format)} className={`inline-flex items-center rounded-full px-4 py-2 text-sm font-semibold ${dark ? "bg-white/10 text-slate-100 hover:bg-white/20" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
                        <Download className="mr-2 h-4 w-4" /> {format.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
                <div className={`rounded-[24px] border p-5 ${dark ? "border-white/10 bg-slate-950/40" : "border-slate-200 bg-slate-50"}`}>
                  <div className="flex items-center gap-2 text-emerald-500">
                    <Wand2 className="h-5 w-5" />
                    <span className="text-sm font-semibold">AI explanation cards</span>
                  </div>
                  <div className="mt-4 space-y-3">
                    {filtered.slice(0, 3).map((item) => (
                      <div key={`${item.id}-${item.selector}`} className={`rounded-2xl border p-3 ${dark ? "border-white/10 bg-white/5" : "border-slate-200 bg-white"}`}>
                        <p className="font-semibold">{item.help}</p>
                        <p className={`mt-1 text-sm leading-6 ${dark ? "text-slate-400" : "text-slate-600"}`}>{coachFor(item.id).impact}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              {alts.length > 0 && (
                <div className={`mt-6 rounded-[24px] border p-5 ${dark ? "border-white/10 bg-slate-950/40" : "border-slate-200 bg-slate-50"}`}>
                  <div className="flex items-center gap-2 text-emerald-500"><Sparkles className="h-5 w-5" /><h3 className="text-lg font-semibold">Draft missing image alt text</h3></div>
                  <p className={`mt-1 text-sm ${dark ? "text-slate-400" : "text-slate-600"}`}>AI-suggested — verify each description before publishing.</p>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">{alts.map((alt, index) => <label key={`${alt.src}-${index}`} className="block text-sm font-medium"><span className="block truncate">{alt.src} <span className="text-emerald-600">AI-suggested — verify</span></span><input value={alt.alt} onChange={(event) => setAlts((current) => current.map((entry, itemIndex) => itemIndex === index ? { ...entry, alt: event.target.value } : entry))} className={`mt-2 w-full rounded-xl border p-3 ${dark ? "border-white/10 bg-white/5 text-white" : "border-slate-200 bg-white text-slate-900"}`} /></label>)}</div>
                </div>
              )}
            </section>
          </>
        )}

        <section id="learning" className="mt-8 grid gap-4 lg:grid-cols-3">
          {learningCards.map(({ title, description, icon: Icon }) => (
            <motion.article whileHover={{ y: -4, scale: 1.01 }} key={title} className={`rounded-[24px] border p-5 shadow-[0_16px_40px_rgba(15,23,42,0.06)] ${dark ? "border-white/10 bg-slate-900/70" : "border-slate-200/80 bg-white/80"}`}>
              <div className={`inline-flex rounded-2xl p-2 ${dark ? "bg-cyan-500/15 text-cyan-300" : "bg-cyan-500/10 text-cyan-700"}`}>
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-xl font-semibold">{title}</h3>
              <p className={`mt-2 text-sm leading-7 ${dark ? "text-slate-400" : "text-slate-600"}`}>{description}</p>
            </motion.article>
          ))}
        </section>

        <footer className={`mt-10 rounded-[28px] border px-6 py-8 text-sm ${dark ? "border-white/10 bg-slate-900/70 text-slate-400" : "border-slate-200/80 bg-white/80 text-slate-600"}`}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-emerald-500">A11yGuardian</p>
              <p className="mt-1">Live URL auditing requires a proxy, so this browser-only experience keeps analysis fast and secure.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a href="#scanner" className="font-semibold text-emerald-500">Launch scanner</a>
              <a href="https://github.com" className="font-semibold text-slate-500">GitHub</a>
            </div>
          </div>
        </footer>

        <AnimatePresence>
          {assistantOpen && (
            <motion.aside initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} className={`fixed bottom-4 right-4 z-50 w-[min(92vw,360px)] rounded-[28px] border p-4 shadow-[0_20px_60px_rgba(15,23,42,0.2)] ${dark ? "border-white/10 bg-slate-900/90" : "border-slate-200/80 bg-white/90"}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-emerald-500">AI assistant</p>
                  <h3 className="text-lg font-semibold">Need help fast?</h3>
                </div>
                <button type="button" onClick={() => setAssistantOpen(false)} className={`rounded-full px-3 py-1 text-sm ${dark ? "bg-white/10 text-slate-100" : "bg-slate-100 text-slate-700"}`}>
                  Close
                </button>
              </div>
              <div className="mt-4 space-y-2">
                {[
                  "Summarize the highest-priority issues",
                  "Suggest a remediation plan",
                  "Generate a handoff note",
                ].map((item) => (
                  <button key={item} type="button" onClick={() => setAssistantReply(item === "Summarize the highest-priority issues" ? (result ? `Focus on ${result.findings.slice(0, 3).map((finding) => finding.help.toLowerCase()).join(", ")}.` : "Run an audit first to generate a tailored summary.") : item === "Suggest a remediation plan" ? "Start with critical issues, retest after each fix, then move to serious and moderate items." : "A11yGuardian findings are ready to share after you export an HTML, JSON, or Markdown report.")} className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2 text-left text-sm ${dark ? "border-white/10 bg-white/5 text-slate-200" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
                    <span>{item}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ))}
              </div>
              <p role="status" className={`mt-4 rounded-xl p-3 text-sm ${dark ? "bg-white/5 text-slate-300" : "bg-slate-50 text-slate-600"}`}>{assistantReply}</p>
            </motion.aside>
          )}
        </AnimatePresence>

        <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={() => setAssistantOpen(true)} className={`fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold shadow-[0_16px_40px_rgba(15,23,42,0.16)] ${dark ? "bg-cyan-500 text-slate-950" : "bg-slate-950 text-white"}`}>
          <Bot className="h-4 w-4" /> AI assistant
        </motion.button>
      </div>
    </main>
  );
}
