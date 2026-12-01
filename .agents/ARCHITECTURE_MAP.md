# Architecture Coordinate Map (Zero-Latency File Index)

Authoritative route, subsystem, and file-location index for `sipswpcalculator`.
**Usage:** Consult this map before broad `grep`/`rg` searches. For behavioral rules, design governance, and workflow gates, see [AGENTS.md](file:///Users/sumeetboga/projects/sipswpcalculator/.agents/AGENTS.md), [systemPatterns.md](file:///Users/sumeetboga/projects/sipswpcalculator/.agents/memory/systemPatterns.md), and `.agents/skills/`.

---

## 1. Calculator Matrix (Route -> Logic -> View)

| Route Slug | PHP Action | Twig Layout & Form Partial | TS Strategy / Driver | Engine / Math Parity | Defaults Key (`calculator_defaults.json`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/` (Home) | `Controllers\RenderHomeAction` | `calculators/home.twig`<br/>`components/calculator-form.twig`<br/>`forms/sip-fields.twig`<br/>`forms/lumpsum-fields.twig`<br/>`forms/swp-fields.twig` | `CalculatorApp.ts`<br/>`controllers/TabController.ts`<br/>`controllers/LumpsumDisclosureController.ts`<br/>`strategies/GrowStrategy.ts` | `MathEngine.ts`<br/>`Services\InvestmentCalculator` | Dual default (`combo`: `sip`, `years`, `rate`, `stepup`, `inflation`, `lumpsum`, `swp_withdrawal`, `swp_years`, `swp_rate`, `swp_stepup`) |
| `/sip-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/sip-fields.twig`<br/>`forms/lumpsum-fields.twig` | `Core\Strategies\SipStrategy`<br/>`controllers/LumpsumDisclosureController.ts`<br/>`strategies/GrowStrategy.ts` | `MathEngine.ts`<br/>`Services\InvestmentCalculator` | `sip`, `years`, `rate`, `stepup`, `lumpsum` (Slot 1B optional) |
| `/swp-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/corpus-field.twig`<br/>`forms/swp-fields.twig` | `Core\Strategies\SwpStrategy`<br/>`strategies/GrowStrategy.ts` | `MathEngine.ts`<br/>`Services\InvestmentCalculator` | `corpus`, `swp_withdrawal`, `years`, `rate`, `inflation` |
| `/sip-step-up-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/sip-fields.twig`<br/>`forms/lumpsum-fields.twig` | `Core\Strategies\StepUpSipStrategy`<br/>`controllers/LumpsumDisclosureController.ts`<br/>`strategies/GrowStrategy.ts` | `MathEngine.ts`<br/>`Services\InvestmentCalculator` | `sip`, `years`, `rate`, `stepup`, `lumpsum` (Slot 1B optional) |
| `/lumpsum-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/lumpsum-only-fields.twig` | `Core\Strategies\LumpsumStrategy`<br/>`strategies/GrowStrategy.ts` | `MathEngine.ts`<br/>`Services\InvestmentCalculator` | `lumpsum`, `years`, `rate` |
| `/retirement-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/sip-fields.twig`<br/>`forms/lumpsum-fields.twig`<br/>`forms/swp-fields.twig` | `Core\Strategies\ComboStrategy`<br/>`controllers/LumpsumDisclosureController.ts`<br/>`strategies/GrowStrategy.ts` | `MathEngine.ts`<br/>`Services\InvestmentCalculator` | Combo defaults (`lumpsum` Slot 1B optional) |
| `/my-first-crore-calculator`<br/>`/target-corpus-calculator`<br/>`/reach-5-crore-via-sip` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/target-corpus-fields.twig` | `Core\Strategies\TargetCorpusStrategy`<br/>`strategies/TargetCorpusStrategy.ts` | `MathEngine.ts`<br/>`Services\InvestmentCalculator` | `target_corpus`, `years`, `rate`, `stepup` |
| `/compound-interest-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/compound-interest-fields.twig` | `Core\Strategies\CompoundInterestStrategy`<br/>`drivers/CompoundInterestDriver.ts` | `engines/CompoundInterestEngine.ts` | `ci_*` |
| `/cagr-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/cagr-fields.twig` | `Core\Strategies\CagrStrategy`<br/>`drivers/CagrDriver.ts` | `engines/CagrEngine.ts` | `cagr_*` |
| `/emi-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/emi-fields.twig` | `Core\Strategies\EmiStrategy`<br/>`drivers/EmiDriver.ts` | `engines/EmiEngine.ts` | `emi_*` |
| `/inflation-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/inflation-fields.twig` | `Core\Strategies\InflationStrategy`<br/>`drivers/InflationDriver.ts` | `engines/InflationEngine.ts` | `inflation_*` |
| `/ppf-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/ppf-fields.twig` | `Core\Strategies\PpfStrategy`<br/>`drivers/PpfDriver.ts` | `engines/PpfEngine.ts` | `ppf_*` |
| `/fd-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/fd-fields.twig` | `Core\Strategies\FdStrategy`<br/>`drivers/FdDriver.ts` | `engines/FdEngine.ts` | `fd_*` |
| `/gratuity-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/gratuity-fields.twig` | `Core\Strategies\GratuityStrategy`<br/>`drivers/GratuityDriver.ts` | `engines/GratuityEngine.ts`<br/>`Core\Math\GratuityEngine.php` | `gratuity_*` |
| `/nps-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/nps-fields.twig` | `Core\Strategies\NpsStrategy`<br/>`drivers/NpsDriver.ts` | `engines/NpsEngine.ts`<br/>`Core\Math\NpsEngine.php` | `nps_*` |
| `/post-retirement-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/post-retirement-fields.twig` | `Core\Strategies\PostRetirementStrategy`<br/>`drivers/PostRetirementDriver.ts` | `engines/PostRetirementEngine.ts`<br/>`Core\Math\PostRetirementEngine.php` | `post_ret_*` |
| `/epf-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/epf-fields.twig` | `Core\Strategies\EpfStrategy`<br/>`drivers/EpfDriver.ts` | `engines/EpfEngine.ts`<br/>`Core\Math\EpfEngine.php` | `epf_*` |
| `/ltcg-tax-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/tax-harvest-fields.twig` | `Core\Strategies\TaxHarvestStrategy`<br/>`drivers/TaxHarvestDriver.ts` | `engines/TaxHarvestEngine.ts`<br/>`Core\Math\TaxHarvestEngine.php` | `tax_*` |
| `/income-tax-calculator` | `Controllers\RenderGuideAction` | `calculators/calculator-guide.twig`<br/>`forms/income-tax-fields.twig` | `Core\Strategies\IncomeTaxStrategy`<br/>`drivers/IncomeTaxDriver.ts` | `engines/IncomeTaxEngine.ts`<br/>`Core\Math\IncomeTaxEngine.php` | `it_*` |
| `/portfolio-checkup` | `Controllers\RenderPortfolioCheckupAction` | `pages/portfolio-checkup.twig`<br/>`layouts/base.twig` | `controllers/PortfolioCheckupController.ts`<br/>`controllers/StudioClientOutputController.ts`<br/>`controllers/CheckupExcelExporter.ts` | `engines/CasParserEngine.ts`<br/>`engines/XirrEngine.ts`<br/>`engines/TaxHarvestLotEngine.ts`<br/>`engines/ThreeBucketEngine.ts`<br/>`engines/FdVsSwpEngine.ts` | Browser-only state (`sipswp_checkup_seed_v1`, `advisor_profile_v1`) |
| `/embed/{slug}` | `Controllers\RenderEmbedAction` | `calculators/embed.twig` | `CalculatorApp.ts` | `MathEngine.ts` | Embedded config |

---

## 2. Interactive Modals & Studio Subsystems Matrix

| Feature / Widget | Twig Template (`src/Views/components/`) | Orchestrating TS Controller / Subsystem | Key Purpose & Capabilities |
| :--- | :--- | :--- | :--- |
| **City FIRE Benchmark** | `city-fire-benchmark.twig` | `subsystems/EngagementSubsystem.ts` | Indian tier-1/tier-2/tier-3 city geo-arbitrage, housing tenure toggles, SWR multipliers (25x-40x) |
| **Stress Test Simulator** | `stress-test-simulator.twig` | `subsystems/LifecycleSubsystem.ts` | Historical crash modeling (2008 GFC, 2020 Covid, 2013 Taper Tantrum) with recovery projections |
| **Tax Waterfall Modal** | `tax-waterfall-modal.twig` | `subsystems/LifecycleSubsystem.ts` | Equity LTCG (12.5% above ₹1.25L under Section 198, Income-tax Act, 2025; formerly Section 112A) & STCG (20%) tax impact |
| **Asset Rebalancing** | `asset-rebalancing.twig` | `subsystems/LifecycleSubsystem.ts` | Equity/Debt drift rebalancing optimizer and trigger alerts |
| **Yearly Breakdown Table** | `yearly-breakdown-table.twig`<br/>`analytical-studio.twig` | `controllers/ResultsController.ts`<br/>`controllers/MobileResultsRenderer.ts`<br/>`controllers/StudioTabController.ts`<br/>`constants/ModeTableSchema.ts` | Mode-aware amortization & statutory schedule, swipeable mobile card carousel (`mobile-breakdown-cards`), compact 3-col list toggle, and studio fusion (`in_studio: true`) |
| **Interactive Chart** | `chart-visualization.twig` | `ChartManager.ts`<br/>`chart/ChartConfigFactory.ts`<br/>`chart/ChartTelemetryController.ts`<br/>`chart/ChartPlugins.ts`<br/>`chart/ChartGradientFactory.ts`<br/>`chart/ChartMilestoneCalculator.ts`<br/>`chart/ChartDatasetBuilder.ts`<br/>`controllers/ChartScrubbingController.ts` | Modularized Chart.js coordinator, config factory, telemetry controller, 7 lifecycle plugins, GPU cached gradient factory, milestone calculator, dataset builder, and scrub cursor |
| **Command Palette & HUD** | `command-palette.twig`<br/>`floating-discovery-hud.twig`<br/>`layouts/base.twig` | `subsystems/ErgonomicsSubsystem.ts`<br/>`controllers/MobileErgonomicDeckController.ts`<br/>`controllers/KeyboardViewportController.ts`<br/>`controllers/FloatingHudController.ts`<br/>`constants/CalculatorRegistry.ts` | Keyboard navigation (`Cmd+K`), quick calculator switching across registered routes, 4-metric real-time mobile floating action dock, honeypot-safe keyboard field stepper bar (`#keyboard-docked-preview`), and sticky tablet/mobile mini-HUD |
| **Hub-and-Spoke Quick Dock & Contextual Bridges** | `calculator-dock.twig`<br/>`forms/sip-fields.twig`<br/>`forms/swp-fields.twig`<br/>`forms/corpus-field.twig` | `controllers/ContextualBridgeController.ts`<br/>`CalculatorApp.ts`<br/>`Core\Twig\AppTwigExtension` | Tier-1 Core Pillars navigation dock with live `calculator_route_count()` badge, dynamic active milestone tab projection, and real-time client-side in-flow milestone blueprint bridges |
| **Slider, Number Input & Slot 1B Disclosure** | `form/input-range-pair.twig`<br/>`forms/lumpsum-fields.twig` | `SliderManager.ts`<br/>`helpers/SliderUiHelper.ts`<br/>`controllers/StepperController.ts`<br/>`controllers/LumpsumDisclosureController.ts` | Two-way synchronized range slider and currency text inputs bounded dynamically by `calculator_defaults.json`, 48px ergonomic touch stepper targets, isolated `group/field` preset chip drawers, and WAI-ARIA Slot 1B Initial Lumpsum disclosure |
| **QR Share, Saved Plans & Multi-Format Exports** | `qr-share-modal.twig`<br/>`chart-visualization.twig`<br/>`pdf-modal.twig` | `subsystems/ExportSubsystem.ts`<br/>`controllers/ExcelExportController.ts`<br/>`controllers/CsvExportController.ts`<br/>`controllers/PdfExportController.ts`<br/>`controllers/QrShareModalController.ts`<br/>`helpers/SavedPlansStorage.ts` | Mode-aware encoded URL share links, canvas QR render, LocalStorage saved plans (`SavedPlansStorage`), Branded PDF proposal, CSV download, and 10-column lazy-loaded SheetJS `.xlsx` multi-sheet workbook export |
| **SEBI Benchmark & Trust** | `sebibenchmark-modal.twig`<br/>`privacy-trust-badge.twig` | `subsystems/EngagementSubsystem.ts` | Regulatory disclosure compliance, index benchmark comparisons, privacy audit badges |
| **Scenario Benchmark Tables** | `scenario-benchmark-table.twig`<br/>`components/benchmarks/*.twig` | Polymorphic `CalculatorStrategyInterface::getBenchmarkTemplate()` & `getBenchmarkTitle()` | Pre-calculated static benchmark matrices for search extraction, partitioned into decoupled partials with sticky first-columns |
| **3-Mode Segmented Selector** | `components/calculator-form.twig` | `controllers/TabController.ts` | Instant toggle between Dual (SIP + SWP), SIP Only, and SWP Only with automatic phase staging and zero reload |
| **Strategy Starter & Guided Wizard** | `strategy-starter.twig` | `controllers/StrategyBlueprintController.ts`<br/>`controllers/WealthQuizController.ts` | 1-click popular goal presets (₹1 Cr, FIRE, Education, Senior SWP) and modal 3-step wealth questionnaire |
| **Embed Calculator Modal** | `embed-modal.twig` | Frontend `<dialog>` / `copyEmbedCodeBtn` | 1-click responsive iframe generator for external financial bloggers and advisors with attribution backlink |
| **Hybrid Workspace Rail** | `components/app-sidebar.twig`<br/>`layouts/base.twig`<br/>`layouts/header.twig` | `controllers/SidebarController.ts` | Collapsible desktop tool rail (`lg+`) across calculator, Checkup Studio & advisor routes; pre-paint `data-sidebar-collapsed` guard defaults to 64px icon rail on `1024px–1535px` and 236px expanded at `>=1536px` |
| **Client & Personal Checkup Studio** | `pages/portfolio-checkup.twig`<br/>`components/studio-tools-strip.twig`<br/>`pdf-modal.twig`<br/>`embed-modal.twig` | `subsystems/EngagementSubsystem.ts`<br/>`controllers/CheckupStudioHandoffController.ts`<br/>`controllers/PortfolioCheckupController.ts`<br/>`controllers/StudioClientOutputController.ts`<br/>`controllers/CheckupExcelExporter.ts` | Direct handoff from workspace rail, top nav & mobile sheet (`Checkup Studio`), numbered homepage/calculator showcase strip (`studio-tools-strip.twig`), offline Wi-Fi-Off CAS PDF parser (`pdfjs-dist`), Multi-PAN family CAS merge, Oldest-Shares-First ₹1.25L Tax Excel pack, 3-Year Crash Cushion + FD vs. SWP comparator, shared `advisor_profile_v1` Branded PDF & Embed studio |
| **For Advisors & CAs Hub (`/for-advisors`)** | `pages/for-advisors.twig`<br/>`layouts/header.twig`<br/>`layouts/footer.twig` | `Controllers\RenderForAdvisorsAction`<br/>`content/meta_pages.json` | Dedicated SEBI RIA / CA / MFD landing page spotlighting Wi-Fi-Off privacy, deep-linked `/portfolio-checkup#cas|#tax|#buckets|#advisor` cards, practice workflows, and JSON-LD `FAQPage` + `BreadcrumbList` |

---

## 3. Document Generation & Export Pipeline

| Export Type | HTTP Trigger Route | Backend Controller Action | Core Service / Template | Frontend Orchestrator |
| :--- | :--- | :--- | :--- | :--- |
| **PDF Report** | `POST /generate-pdf` | `Controllers\GeneratePdfAction` | `Services\PdfGeneratorService`<br/>`Services\SpecializedReportBuilder`<br/>`Core\PdfReportTemplate`<br/>`Views/pdf/report.twig`<br/>`Views/pdf/components/*.twig`<br/>`Views/components/pdf-modal.twig`<br/>`Core\PdfReportStylesheet`<br/>`Core\PdfReportTableBuilder` | `subsystems/ExportSubsystem.ts`<br/>`controllers/PdfExportController.ts` |
| **CSV Amortization** | `POST /download-csv` | `Controllers\DownloadCsvAction` | `Services\CsvExportServiceInterface`<br/>(`Services\CsvExportService`, `generateDynamic()`)<br/>`Services\SpecializedReportBuilder`<br/>`Core\Math\CagrEngine::generateSchedule()` | `subsystems/ExportSubsystem.ts` (`downloadCsv()`) |

---

## 4. Admin Telemetry & Analytics Pipeline

| Component | Route / Path | Action / Class | Database / Storage Layer | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Live Telemetry API** | `POST /log_insight` | `Controllers\LogInsightApiAction` | `Core\AnonymizedInsightLogger`<br/>`Core\InsightRepository`<br/>`database/insights.sqlite` | Privacy-safe calculation telemetry logging without PII |
| **Admin Dashboard** | `GET /admin_insights`<br/>`POST /admin_insights` | `Controllers\ShowAdminDashboardAction`<br/>`Controllers\ProcessAdminLoginAction`<br/>`Controllers\ProcessAdminLogoutAction` | `src/Views/admin/dashboard.twig`<br/>`Core\AdminDashboardPresenter`<br/>`Core\AdminAuthService` | Operational telemetry dashboard with session auth & rate-limiting |
| **Database Migrations** | CLI (`php bin/migrate`) / `.github/workflows/deploy.yml` | `Core\DatabaseMigrator` | `database/migrations/` | Canonical SQLite schema initialization & migrations |
| **IndexNow Submission CLI** | `bin/indexnow` | Standalone CLI | `ade10b6f29714f90b6e4666dc36468b3.txt`<br/>`url.txt` | Submits published/updated site URLs to IndexNow (Bing/Yandex) |
| **SEO & Analytics MCP Server** | `scripts/seo-mcp/server.py` | FastMCP Service | GSC API, Bing Webmaster API, GA4 Data & Admin API | Model Context Protocol server exposing `gsc_*`, `bing_*`, and `ga4_*` tools |
| **Telemetry Pruning** | Service | `Services\TelemetryPruningServiceInterface`<br/>(`Services\TelemetryPruningService`) | `Core\InsightRepository` | Prunes telemetry logs beyond retention policy limits |

---

## 5. Content Repositories, Config & Test Suites

| Content / Config Domain | Source Path | Loader / Registry | Primary Consumers / Tests |
| :--- | :--- | :--- | :--- |
| **Defaults & Range Limits** | `content/calculator_defaults.json` | `Services\ConfigService` | `calculator-guide.twig`, `home.twig`, `CalculatorApp.ts` |
| **Calculator Registry** | `content/calculator_registry.json` | `Core\Config\CalculatorRegistry`<br/>`constants/CalculatorRegistry.ts`<br/>`Core\Twig\AppTwigExtension` | Single SSoT for modes, routes, strategy classes, form partials, `calculator_route_count()`, and `is_calculator_route()` |
| **Theme Design Tokens** | `content/theme_tokens.json` | `Services\ConfigService`<br/>`constants/ThemeTokens.ts` | `#calculator-app-state` Data Island, `ThemeTokenParityTest.php`, `DesignTokenAuditTest.php` |
| **SEO FAQs & Glossary** | `content/faqs.json`<br/>`content/glossary.json` | `Core\FaqRepository`<br/>`Core\GlossaryRepository` | `components/guide-faq.twig`, `Core\Factories\SchemaFactory`, `src/Views/pages/glossary.twig` |
| **Educational Guides & Blog** | `content/calculators/*.md`<br/>`content/blog/*.md` | `Core\ContentManager`<br/>`Core\BlogRepository` | `Services\GuideViewModelBuilder`, `calculators/calculator-guide.twig`, `src/Views/pages/post.twig` |
| **Categories, Pillars & Links** | `content/categories.json`<br/>`content/calculator_pillar_guides.json`<br/>`content/calculator_links.json` | `Services\GuideViewModelBuilder`<br/>`Controllers\RenderHomeAction` | `related-pillar-guides.twig`, `related-calculators.twig`, `calculator-dock.twig`, `calculators/home.twig` |
| **Meta, Redirects & Rate Limits** | `content/meta_pages.json`<br/>`content/redirects.json`<br/>`content/rate_limits.json` | `Core\MetaManager`<br/>`Core\RedirectLoader`<br/>`Services\RateLimiter` | `layouts/base.twig`, `Core\Router.php`, `LogInsightApiAction`, `GeneratePdfAction` |
| **Stylesheets & Build Pipeline** | `resources/css/input.css`<br/>`resources/css/styles.css`<br/>`resources/js/app.ts` | `vite.config.js` | Tailwind CSS v4 directives & cascade layers, Vite bundle output in `public/dist/` |
| **Test Suites** | `tests/parity_check.php`<br/>`tests/checkup_engines_test.ts`<br/>`tests/Unit/`<br/>`tests/Integration/` | `composer.json` (`check-all`)<br/>`package.json` (`test`) | Math parity check, Checkup Studio TS engine tests, PHPStan Level 8, PSR-12 CodeSniffer, PHPUnit unit & integration suites |
