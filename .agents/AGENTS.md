# Workspace Instructions & Engineering Rules

Adhere to these rules for all development, design, and planning tasks in `sipswpcalculator`.

---

### 1. Engineering, Database & Git Governance
* **Engineering Standards:** Write clean, modular, SOLID code following DRY, KISS, YAGNI, Postel's Law, and Command-Query Separation (CQS). Never invent phantom classes, endpoints, or dependencies.
* **Zero-Guesswork Mandate:** Never extrapolate or assume requirements when a trade-off, ambiguity, or architectural fork arises—pause and ask the human admin first.
* **No Runtime Debug Output:** Never use `echo`, `print_r()`, or `var_dump()` in controllers or services; use `error_log()`.
* **Database & Hosting Discipline:** Schema migrations run strictly via CLI (`php bin/migrate`); never add web migration endpoints or SSH directly to modify production. Configure SQLite PDO connections with `PRAGMA journal_mode = WAL;`, `PRAGMA synchronous = NORMAL;`, and `PRAGMA busy_timeout = 5000;`.
* **Human-Only Git Commits & Merges:** AI agents must NEVER run `git commit`, `git merge`, `git push`, or switch git branches. Leave verified changes uncommitted in the working tree for human review.

---

### 2. Design System & Product Taste Governance
* **Pure Light Daylight Theme:** Model surfaces after Linear and Stripe (`bg-white/85` to `bg-white/95`, `bg-slate-50/80`, `border-slate-200/90`, `text-slate-900` / `text-slate-700`). Heavy dark surface blocks (`bg-slate-900`, `bg-slate-950`), untyped grays (`*-gray-*`), and generic `blue-*` tokens are strictly prohibited.
* **Dual-Engine Palette:**
  - **Stage 1 (SIP / Accumulation):** Institutional Emerald (`emerald-600` / `emerald-700`).
  - **Stage 2 (SWP / Retirement Cashflows):** Warm Amber (`amber-600` / `amber-700`, `text-amber-900`).
  - **Sovereign Instruments (FD / Sovereign):** Sovereign Indigo (`indigo-600` / `indigo-700`, `text-indigo-950`).
  - Single source of truth for palette tokens: `content/theme_tokens.json`. See `.agents/memory/systemPatterns.md` for CSS cascade layers, Grid layout, and slider invariants.
* **Plain-Language & Low-Friction Rules (Hard Rules):**
  - **3-Second Plain-Language Test:** Primary buttons, tabs, card titles, and controls must make immediate sense to an everyday investor without looking up tax or finance jargon. Statutory citations and industry acronyms (`Section 198`, `§112A`, `FIFO`, `XIRR`, `SWR`, `ARN/RIA`) belong only in small secondary tooltips/footers or below-the-fold educational guides—never on primary buttons or summary headers.
  - **Surface-First Discoverability:** Do not bury useful actions inside a generic `More` menu or layered modals. If a toolbar feels crowded, remove low-value clutter rather than hiding core tools behind extra clicks.
  - **Zero Unrequested SaaS/Growth Tropes:** Never add blurred preview teasers, `Vote` polls, feedback boxes, or promotional upsells unless explicitly requested by the admin. Deliver the direct, working answer first.

---

### 3. SEO, Localization & Statutory Reference
* **SEO & Schemas:** Page `<title>` tags must stay strictly between **10 and 65 characters** (`SeoMetadataValidatorTest.php`). Every calculator route outputs `SoftwareApplication`, `FAQPage`, `BreadcrumbList`, and `HowTo` via `SchemaFactory.php` and `HomeSchemaBuilder.php`. Self-served `AggregateRating` schemas are strictly forbidden.
* **Indian English & Finance Localization:** Enforce strict Indian English spelling across all user-facing copy, templates, TS strings, SEO metadata, and exports (`analyse`, `analyser`, `optimise`, `personalised`, `labelling`, `check-up`). Use standard Indian finance terminology matching CAMS, KFintech, SEBI, and Income-tax usage (`Unrealised Gain`, `LTCG Tax Harvesting`, `First Client Review`, `March Tax-Harvesting Review`), and avoid Western SaaS buzzwords (`FinTech Suite`, `Studio`, `Prospect Discovery`, `Tax Sprint`, `Profit Reset`). Format rupee amounts using standard Indian numbering (`₹1,00,000`, `₹49,000`, `₹16,250`, `₹1.50 Lakh`, `₹2.50 Crore`), using exact comma-formatted Indian figures rather than mixing `₹49k` abbreviations alongside `Lakh` / `Crore` where exact sub-lakh figures fit.
* **Canonical Tax Citation:** Under the **Income-tax Act, 2025** (effective April 1, 2026), equity LTCG (12.5% above ₹1,25,000/yr) is governed by **Section 198** (replacing Section 112A of the 1961 Act). Keep primary UI labels in plain English, and cite **Section 198 of the Income-tax Act, 2025** in statutory footnotes/docs (optionally noting *formerly Section 112A* in educational SEO guides where users search `"112A"`).

---

### 4. Core Architectural Invariants
* **Client-Side Zero-Latency Math:** Never replace `MathEngine.ts` / `engines/*.ts` computations with AJAX/API calls. Keep TypeScript and PHP calculations strictly synchronized via `tests/parity_check.php`.
* **Client Owns Dynamic DOM + Data Island Pattern:** PHP/Twig serves SEO metadata, skeleton containers, and a single `<script type="application/json" id="calculator-app-state">` Data Island—never `window.*` globals or scattered state attributes. TypeScript hydrates and owns all live DOM updates.
* **Vite & Twig Wiring:** Every layout must include `{{ vite_client() }}`, `{{ vite_css('resources/js/app.ts') }}`, and `<script type="module" src="{{ vite_asset('resources/js/app.ts') }}"></script>`.
* **Context Anchoring:** Consult `.agents/ARCHITECTURE_MAP.md` before broad directory searches/greps, and read `.agents/memory/systemPatterns.md` + `.agents/skills/` (`architecture-nuances`, `production-traps`, `mathematical-precision-guardrails`) when touching CSS layers, hosting, or math.

---

### 5. Proportional 2-Tier Workflow & Verification
Match process weight to the size of the change:
* **Tier A — Small / Routine Changes** (copy edits, plain-language renames, CSS tweaks, single-file bug fixes): Clarify any ambiguity -> edit directly -> run relevant checks -> update `.agents/memory/activeContext.md`. No heavyweight `implementation_plan.md` required.
* **Tier B — New Features / Multi-File Refactors:**
  1. **Context:** Read `.agents/ARCHITECTURE_MAP.md` and `.agents/memory/activeContext.md`.
  2. **Plan:** Create a focused `implementation_plan.md` opening with a **Direct Utility Check** (*Simplest Direct Version vs. Proposed UI*: 3-second plain language, surface-first access, zero bloat), followed by exact files, contracts, and edge cases. Pause on trade-offs and wait for human approval before coding.
  3. **Implement & Verify:** Execute the approved plan cleanly, run verification gates, and keep `README.md`, `.agents/ARCHITECTURE_MAP.md`, and `.agents/memory/activeContext.md` in sync (never leave stale paths or counts).
* **Verification Gates:**
  - *Tier 1 (Build & Math Parity):* `npm run typecheck && npm run build` and `php tests/parity_check.php`
  - *Tier 2 (Integration / Route Check):* Local PHP server `curl` check or `vendor/bin/phpunit tests/Integration` (`BypassSandbox: true` only when socket binding is needed)
  - *Tier 3 (Full Gate):* `composer check-all` (PHPStan Level 8, PSR-12, full PHPUnit suite)
* **Blocker & Vendor Debugging Guardrail:** Never loop-grep minified `dist/assets/*.js` chunks (inspect `node_modules/` or isolate in a small script), keep browser subagent checks single-shot and only for visual verification, and escalate to the admin rather than inventing architectural workarounds when blocked.
