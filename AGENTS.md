# Working on A11yGuardian

- Keep all auditing client-side unless adding the explicitly optional, key-protected LLM enhancement.
- Do not weaken the audit iframe: it must use `sandbox="allow-scripts"` only, never `allow-same-origin` or popups.
- The user HTML must be parsed with `DOMParser`; remove executable page scripts and event handler attributes before serializing it to the audit frame.
- Retain the in-frame CSP and inject axe only into the isolated frame.
- Run `npm test`, `npm run typecheck`, and `npm run build` before handoff. Update tests with behavior changes.
