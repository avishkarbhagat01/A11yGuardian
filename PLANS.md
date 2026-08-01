# A11yGuardian delivery plan

## Milestones

1. Scaffold a Next.js App Router TypeScript application with Tailwind, Vitest, and Playwright.
2. Build the secure client audit pipeline: DOMParser sanitization, a sandboxed `allow-scripts` iframe, in-frame CSP, and in-frame axe injection.
3. Build the mobile-first accessible audit UI, scoring, findings, deterministic alt-text suggestions, and Markdown reports.
4. Add sample content, documentation, tests, and deployment material.
5. Run the acceptance checks and review the implementation.

## Acceptance commands

```powershell
npm install
npm test
npm run typecheck
npm run build
npx playwright test
npm run dev
```

With the development server running, choose **Load sample** and **Run audit**. The page must show severity groups, a 0–100 score, image suggestions, and a Markdown report download.
