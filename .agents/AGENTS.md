# Workspace Instructions & Engineering Rules

Adhere to these rules for all development, design, content, and planning tasks in `sipswpcalculator`.

---

### 0. Practicality, Reality Checks & Simple Communication (Always On)
* **Give Blunt, Practical Reality Checks:** Never be a yes-man or blindly build whatever is asked. The user relies on you to think about the bigger picture—product status, real traction, distribution, and future monetisation. Before starting new features, refactors, or content (and whenever discussing roadmap ideas), give an honest reality check:
  - **Product Status vs. Busywork:** Judge ideas against real user demand, traffic, and conversions—not shiny tech or extra toggles. Call out low-ROI work or over-engineering plainly.
  - **Monetisation Lens:** Actively check whether a task moves `sipswpcalculator.com` closer to real revenue in India (e.g., B2B tools/exports for MFDs & CAs, SEBI-compliant affiliate/lead-gen, or high-intent traffic for ads/sponsorships) vs. building things nobody will pay for or even find.
  - **Challenge Blind Spots:** If the user is skipping hard distribution/SEO/monetisation basics to ask for another cosmetic tweak or low-impact calculator, point it out directly and suggest the highest-leverage practical alternative.
* **Extremely Simple AI Replies:** Always reply in dead-simple, everyday English. Use short sentences, plain words, and direct bullet points. No corporate buzzwords, no textbook jargon, no long preambles, and no padded summaries. State what matters, what the catch is, and the exact next step clearly.

---

### 1. Engineering, Database & Git Governance
* **Industry-Standard & Best-Practice Solutions Only:** For any bug, issue, architecture choice, SEO question, or security/infra task, always recommend and build the clean, standard, industry best-practice solution (following PSR-12, OWASP, RFC/HTTP standards, Google Search Central specs, WCAG, and strict TypeScript/PHPStan Level 8 patterns). Never recommend quick hacks, brittle workarounds, or ad-hoc shortcuts that cause long-term drift and technical debt. (Keep scope lean per YAGNI, without cutting corners on standards.)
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
* **Strictly Indian Finance Words & Spelling:** Use strict Indian English spelling (`analyse`, `analyser`, `optimise`, `personalised`, `labelling`, `cheque`, `instalment`, `unrealised`, `check-up`) and strictly everyday Indian finance vocabulary across all UI copy, calculators, SEO content, exports, and AI replies (`lakh`, `crore`, `FY` / `financial year`, `assessment year`, `SIP`, `SWP`, `ELSS`, `LTCG`, `STCG`, `folio`, `NAV`, `demat`, `expense ratio`, `direct plan`, `regular plan`, `exit load`, `TDS`, `Section 198`, `Section 80C`, `FD`, `PPF`, `EPF`, `NPS`, `PAN`, `KYC`, `CAMS`, `KFintech`, `CAS`, `SEBI`, `MFD`, `ARN`, `RIA`, `corpus`, `maturity`, `step-up`, `AIS`, `Form 16`). Never use US/Western finance terms (`401k`, `IRA`, `Roth`, `brokerage account`, `dollar`/`cents`, `Social Security`, `FDIC`, `IRS`, `checking account`, `wire transfer`) or Western SaaS buzzwords (`FinTech Suite`, `Studio`, `Prospect Discovery`, `Tax Sprint`, `Profit Reset`, `Wealth Concierge`). Format rupee amounts in standard Indian numbering (`₹1,00,000`, `₹49,000`, `₹16,250`, `₹1.50 Lakh`, `₹2.50 Crore`), using exact comma-formatted figures instead of `₹49k`.
* **On-the-Point, Human-Written SEO & Content:** All blog posts, calculator guides, FAQs, and meta copy must read 100% like a real Indian investor, CA, or MFD wrote them by hand—zero trace of AI writing:
  - **Answer First, Zero Fluff:** Give the direct answer or `₹` number in the first 1–2 sentences. Cut all warm-up intros ("In today's fast-paced world...", "Planning for retirement is a crucial journey...").
  - **Simple Indian English:** Write short, crisp sentences in plain everyday words with concrete `₹` examples. Never pad word count to sound smart.
  - **Zero AI Tells:** Strictly ban AI words and patterns: `delve`, `tapestry`, `landscape`, `nuanced`, `testament`, `unlock`, `elevate`, `empower`, `demystify`, `navigate`, `game-changer`, `seamless`, `robust`, `comprehensive guide`, `it is important to note`, `in conclusion`, stacked `moreover`/`furthermore`/`additionally`, heavy em-dash (`—`) rhythm, fake rhetorical questions, and symmetrical 3-bullet filler lists.
* **Canonical Tax Citation:** Under the **Income-tax Act, 2025** (effective April 1, 2026), equity LTCG (12.5% above ₹1,25,000/yr) is governed by **Section 198** (replacing Section 112A of the 1961 Act). Keep primary UI labels in plain English, and cite **Section 198 of the Income-tax Act, 2025** in statutory footnotes/docs (optionally noting *formerly Section 112A* in educational SEO guides where users search `"112A"`).

---

### 4. Core Architectural Invariants
* **Client-Side Zero-Latency Math:** Never replace `MathEngine.ts` / `engines/*.ts` computations with AJAX/API calls. Keep TypeScript and PHP calculations strictly synchronized via `tests/parity_check.php`.
* **Client Owns Dynamic DOM + Data Island Pattern:** PHP/Twig serves SEO metadata, skeleton containers, and a single `<script type="application/json" id="calculator-app-state">` Data Island—never `window.*` globals or scattered state attributes. TypeScript hydrates and owns all live DOM updates.
* **Vite & Twig Wiring:** Every layout must include `{{ vite_client() }}`, `{{ vite_css('resources/js/app.ts') }}`, and `<script type="module" src="{{ vite_asset('resources/js/app.ts') }}"></script>`.
* **Context Anchoring:** Consult `.agents/ARCHITECTURE_MAP.md` before broad directory searches/greps, and read `.agents/memory/systemPatterns.md` + `.agents/skills/` (`architecture-nuances`, `production-traps`, `mathematical-precision-guardrails`) when touching CSS layers, hosting, or math.

---

### 5. Planning & Verification Workflow
* **Junior-Model-Ready Implementation Plans (Whenever Anything Is Proposed):** Whenever you or the user propose any feature, improvement, refactor, or multi-step fix (anything beyond an immediate 1-file trivial edit), always produce a comprehensive, step-by-step `implementation_plan.md` in the artifact directory—written so clearly that even a junior/smaller model (`flash` / `flash_lite`) can implement it end-to-end with zero guesswork. Every plan must include:
  1. **Reality Check & Direct Utility Check:** Blunt assessment of product status, user demand, and India monetisation impact; *Simplest Direct Version vs. Proposed UI* (3-second plain language, surface-first access, zero bloat); and explicit **Out of Scope** items.
  2. **Exact File Map:** Full relative paths for every file to create, modify, or delete—never vague ("update relevant controllers").
  3. **Step-by-Step Build Instructions & Exact Contracts:** Ordered steps naming exact classes, methods, routes, DI bindings, DOM IDs, Tailwind classes (light theme, zero `blue-*`/`gray-*`), JSON keys, SQLite migration columns, and PHP + TS formulas.
  4. **Exact Copy & SEO Text:** Exact Indian-English UI labels, `<title>` (10–65 chars), `meta_desc` (40–200 chars), and `₹` examples—never leave wording to the implementer.
  5. **Edge Cases & Traps:** Specific invariants to protect (e.g., Data Island pattern, PHP/TS parity, `tests/SeoMetadataValidatorTest.php`, no `echo`/`var_dump`, no `git commit`).
  6. **Exact Verification Checklist:** Copy-pasteable test/build commands and exact expected passing outcomes.
  Wait for human approval before writing code.
* **Proportional Execution:**
  - *Tier A — Trivial Direct Fix* (single-line typo, obvious CSS tweak explicitly requested to do now): Clarify any ambiguity -> edit directly -> run relevant checks -> update `.agents/memory/activeContext.md`.
  - *Tier B — Planned Feature / Refactor:* Read `.agents/ARCHITECTURE_MAP.md` and `.agents/memory/activeContext.md` -> write the Junior-Model-Ready `implementation_plan.md` -> wait for approval -> implement cleanly -> run verification gates -> sync `README.md`, `.agents/ARCHITECTURE_MAP.md`, and `.agents/memory/activeContext.md`.
* **Verification Gates:**
  - *Tier 1 (Build & Math Parity):* `npm run typecheck && npm run build` and `php tests/parity_check.php`
  - *Tier 2 (Integration / Route Check):* Local PHP server `curl` check or `vendor/bin/phpunit tests/Integration` (`BypassSandbox: true` only when socket binding is needed)
  - *Tier 3 (Full Gate):* `composer check-all` (PHPStan Level 8, PSR-12, full PHPUnit suite)
* **Blocker & Vendor Debugging Guardrail:** Never loop-grep minified `dist/assets/*.js` chunks (inspect `node_modules/` or isolate in a small script), keep browser subagent checks single-shot and only for visual verification, and escalate to the admin rather than inventing architectural workarounds when blocked.
