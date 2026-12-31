import { CurrencyFormatter } from '../CurrencyHelper.ts';
import { CasParserEngine, type CsvHoldingRow } from '../engines/CasParserEngine.ts';
import { BrokerReportParser, type BrokerParseResult } from '../engines/BrokerReportParser.ts';
import type { AssetCategory, BrokerSource, ParsedFundScheme, PlanKind, PortfolioFeeSummary } from '../engines/CheckupTypes.ts';
import { TaxHarvestLotEngine, type TaxHarvestPlanResult } from '../engines/TaxHarvestLotEngine.ts';
import { ThreeBucketEngine, type CrashScenario, type ThreeBucketPlanResult } from '../engines/ThreeBucketEngine.ts';
import { FdVsSwpEngine, type FdVsSwpResult } from '../engines/FdVsSwpEngine.ts';
import { CheckupExcelExporter } from './CheckupExcelExporter.ts';
import { StudioClientOutputController } from './StudioClientOutputController.ts';
import { bindAdvisorPackWaitlists } from '../helpers/ExportLeadPrompt.ts';
import { AnalyticsService } from '../AnalyticsLogger.ts';
import { BROKER_EXPORT_GUIDES } from '../checkup/CheckupBrokerGuides.ts';
import {
    renderCheckupFdVsSwpPanel,
    renderCheckupSchemesTable,
    renderCheckupSummaryCards,
    renderCheckupTaxPanel,
    renderCheckupThreeBucketPanel,
    setCheckupStatusBanner,
    type CheckupRenderState,
} from '../checkup/CheckupPanelRenderer.ts';

type CheckupTab = 'cas' | 'tax' | 'buckets' | 'advisor';

interface CalculatorSeedState {
    corpus?: number;
    monthlyWithdrawal?: number;
    years?: number;
    inflationPct?: number;
    isRegularPlan?: boolean;
    unrealizedGainPct?: number;
}

const CHECKUP_SEED_STORAGE_KEY = 'sipswp_checkup_seed_v1';

/**
 * Interactive controller for the dedicated /portfolio-checkup workspace page.
 * Runs all 4 free tools (Private CAS PDF X-Ray, Tax Excel Pack, 3-Year Crash Safety Plan,
 * and Vetted SEBI Fee-Only Advisor Check) 100% locally inside the user's browser.
 */
export class PortfolioCheckupController {
    private formatter = new CurrencyFormatter('en-IN', 'INR', '₹');
    private schemes: ParsedFundScheme[] = [];
    private includeTwoFySplit: boolean = false;
    private includeCess: boolean = true;
    private alreadyBookedLtcgInr: number = 0;
    private crashScenario: CrashScenario = 'year1_crash';
    private bucket1Years: number = 3;
    private fdTaxSlabPct: number = 30;

    private summary!: PortfolioFeeSummary;
    private taxPlan!: TaxHarvestPlanResult;
    private threeBucket!: ThreeBucketPlanResult;
    private fdVsSwp!: FdVsSwpResult;

    private lastPdfBuffer: ArrayBuffer | null = null;
    private activeBrokerSource: BrokerSource = 'cas';
    private advisorCheckedSignals: Set<string> = new Set();
    private studioOutputController: StudioClientOutputController;
    private isDemoMode: boolean = true;
    private demoPortfolioLabel: string = '₹75L Regular Mix';
    private expandedSchemeIds: Set<string> = new Set();
    private runOfflineWarmup: ((isUserInitiated?: boolean) => Promise<void>) | null = null;

    constructor() {
        this.studioOutputController = new StudioClientOutputController(() => this.threeBucket);
    }

    init(): void {
        const root = document.getElementById('portfolio-checkup-app');
        if (!root) return;

        AnalyticsService.sendFunnelEvent('checkup_open');
        this.loadInitialPortfolio();
        this.bindTabs();
        this.bindBrokerSourceTabs();
        this.bindCasUploadAndEntry();
        this.bindTaxControls();
        this.bindThreeBucketControls();
        this.bindAdvisorChecklist();
        this.bindOfflineReadiness();
        this.recomputeAllAndRender();
        this.studioOutputController.init();
        bindAdvisorPackWaitlists();

        const hash = window.location.hash.replace('#', '');
        const queryTab = new URLSearchParams(window.location.search).get('tab');
        const initialTab = (queryTab || hash) as CheckupTab;
        if (initialTab === 'cas' || initialTab === 'tax' || initialTab === 'buckets' || initialTab === 'advisor') {
            this.switchTab(initialTab);
            if (initialTab !== 'cas') {
                document.getElementById(`checkup-panel-${initialTab}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }
    }

    private loadInitialPortfolio(): void {
        try {
            const rawSeed = sessionStorage.getItem(CHECKUP_SEED_STORAGE_KEY);
            if (rawSeed) {
                const parsed = JSON.parse(rawSeed) as CalculatorSeedState;
                if (parsed.corpus && parsed.corpus > 50000) {
                    const gainShare = Math.max(0.1, Math.min(0.75, (parsed.unrealizedGainPct ?? 35) / 100));
                    const totalCorpus = Math.round(parsed.corpus);
                    const totalCost = Math.round(totalCorpus * (1 - gainShare));
                    const equityShare = 0.72;
                    const debtShare = 0.28;
                    const eqDate = new Date(Date.now() - 780 * 86400000).toISOString().slice(0, 10);
                    const debtDate = new Date(Date.now() - 410 * 86400000).toISOString().slice(0, 10);

                    const plan: PlanKind = parsed.isRegularPlan === false ? 'direct' : 'regular';
                    this.schemes = CasParserEngine.fromManualRows([
                        {
                            fundName: `Your Planned Equity Fund (${plan === 'regular' ? 'Regular' : 'Direct'} Plan)`,
                            plan,
                            category: 'equity',
                            investedCost: Math.round(totalCost * equityShare),
                            currentValue: Math.round(totalCorpus * equityShare),
                            purchaseDate: eqDate,
                        },
                        {
                            fundName: 'Debt / Arbitrage Cushion Fund - Direct Growth',
                            plan: 'direct',
                            category: 'debt',
                            investedCost: Math.round(totalCost * debtShare),
                            currentValue: Math.round(totalCorpus * debtShare),
                            purchaseDate: debtDate,
                        },
                    ]);

                    this.isDemoMode = false;
                    this.seedBucketInputs(
                        totalCorpus,
                        parsed.monthlyWithdrawal || Math.round((totalCorpus * 0.065) / 12),
                        parsed.years || 20,
                        parsed.inflationPct ?? 6
                    );
                    this.setStatusBanner('Loaded your active calculator plan on this device.', 'success');
                    return;
                }
            }
        } catch {
            // Fall through to default sample
        }

        this.isDemoMode = true;
        this.demoPortfolioLabel = '₹75L Regular Mix';
        this.schemes = CasParserEngine.buildSamplePortfolio('pre_retiree_regular');
        this.seedBucketInputs(7500000, 48750, 20, 6);
    }

    private seedBucketInputs(corpus: number, monthly: number, years: number, inflation: number): void {
        const setVal = (id: string, val: number) => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            if (el) el.value = String(Math.round(val));
        };
        setVal('bucket-corpus-input', corpus);
        setVal('bucket-withdrawal-input', monthly);
        setVal('bucket-years-input', years);
        setVal('bucket-inflation-input', inflation);
    }

    private bindTabs(): void {
        document.querySelectorAll<HTMLButtonElement>('[data-checkup-tab]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const tab = btn.dataset.checkupTab as CheckupTab | undefined;
                if (!tab) return;
                const wasSelected = btn.getAttribute('aria-selected') === 'true';
                this.switchTab(tab);
                if (!wasSelected) {
                    AnalyticsService.trackGa4Event('checkup_tab_switch', {
                        tab_id: tab,
                    });
                }
            });
        });
    }

    private switchTab(tab: CheckupTab): void {
        document.querySelectorAll<HTMLButtonElement>('[data-checkup-tab]').forEach((btn) => {
            const isActive = btn.dataset.checkupTab === tab;
            btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
            btn.className = isActive
                ? 'pb-2.5 px-1 border-b-2 border-emerald-600 text-emerald-700 font-bold text-ui-xs sm:text-ui-sm cursor-pointer whitespace-nowrap transition-colors'
                : 'pb-2.5 px-1 border-b-2 border-transparent text-slate-600 hover:text-slate-900 font-medium text-ui-xs sm:text-ui-sm cursor-pointer whitespace-nowrap transition-colors';
        });

        (['cas', 'tax', 'buckets', 'advisor'] as CheckupTab[]).forEach((panelKey) => {
            const panel = document.getElementById(`checkup-panel-${panelKey}`);
            if (panel) {
                panel.classList.toggle('hidden', panelKey !== tab);
            }
        });

        if (typeof window !== 'undefined' && window.history?.replaceState) {
            window.history.replaceState(null, '', `#${tab}`);
        }
    }

    private getOwnerAndMergeFlags(): { ownerLabel: string; mergeExisting: boolean } {
        const ownerLabel = (document.getElementById('cas-owner-select') as HTMLSelectElement | null)?.value || 'Self';
        const mergeExisting = (document.getElementById('cas-merge-toggle') as HTMLInputElement | null)?.checked ?? false;
        return { ownerLabel, mergeExisting };
    }

    private bindBrokerSourceTabs(): void {
        document.querySelectorAll<HTMLButtonElement>('[data-broker-source]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const source = (btn.dataset.brokerSource as BrokerSource | undefined) || 'cas';
                this.switchBrokerSource(source);
            });
        });
    }

    private switchBrokerSource(source: BrokerSource): void {
        this.activeBrokerSource = source;
        document.querySelectorAll<HTMLButtonElement>('[data-broker-source]').forEach((btn) => {
            const isActive = btn.dataset.brokerSource === source;
            btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
            btn.className = isActive
                ? 'px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold text-caption shadow-subtle cursor-pointer transition-all text-center'
                : 'px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300/80 font-bold text-caption shadow-flat cursor-pointer transition-all text-center';
        });

        const cfg = BROKER_EXPORT_GUIDES[source] || BROKER_EXPORT_GUIDES.cas;
        const titleEl = document.getElementById('broker-guide-title');
        const formatsEl = document.getElementById('broker-guide-formats');
        const stepsEl = document.getElementById('broker-guide-steps');
        const dropTitleEl = document.getElementById('cas-dropzone-title');

        if (titleEl) titleEl.textContent = cfg.title;
        if (formatsEl) formatsEl.textContent = cfg.formats;
        if (dropTitleEl) {
            dropTitleEl.textContent = `Drop ${cfg.dropTitle.replace(/^Select\s+/i, '')} (${cfg.formats}) — stays on your device`;
        }
        if (stepsEl) {
            stepsEl.replaceChildren();
            cfg.steps.forEach((step) => {
                const li = document.createElement('li');
                li.append(document.createTextNode(step.lead));
                const strong = document.createElement('strong');
                strong.className = 'text-slate-900';
                strong.textContent = step.strong;
                li.append(strong, document.createTextNode(step.tail));
                stepsEl.appendChild(li);
            });
        }
    }

    private applyBrokerParseResult(
        parsed: BrokerParseResult,
        ownerLabel: string,
        mergeExisting: boolean
    ): void {
        if (parsed.kind === 'capital_gains_only' && parsed.capitalGainsSummary) {
            const cg = parsed.capitalGainsSummary;
            this.setStatusBanner(
                `Groww / Broker Capital Gains report detected (${cg.rowCount} realised exits; ${this.formatter.formatExactUnderLakh(cg.totalRealisedGainInr)} total gain: ${this.formatter.formatExactUnderLakh(cg.ltcgInr)} LTCG, ${this.formatter.formatExactUnderLakh(cg.stcgInr)} STCG). Sold redemptions are not added to active holdings — export your Mutual Fund Holdings CSV/XLSX or CDSL / MFCentral CAS PDF for live check-up.`,
                'info'
            );
            return;
        }

        if (parsed.schemes.length === 0) {
            this.setStatusBanner(
                parsed.errorMessage || 'Could not find valid Mutual Fund rows in this file. Check that Mutual Funds (not Equity stocks only) are exported.',
                'error'
            );
            return;
        }

        const assigned = CasParserEngine.assignOwnerLabel(
            parsed.schemes,
            ownerLabel,
            `${parsed.kind}-${Date.now()}`
        );

        if (parsed.kind === 'tradebook') {
            const hasHoldingsToEnrich = this.schemes.some(
                (s) => s.hasPurchaseDates === false || s.sourceBroker === 'coin' || s.folio === 'Coin Demat'
            );
            if (hasHoldingsToEnrich) {
                const mergeSummary = BrokerReportParser.mergeTradebookIntoHoldings(this.schemes, assigned);
                this.schemes = mergeSummary.schemes;
                this.isDemoMode = false;
                this.syncBucketCorpusFromPortfolio();
                this.recomputeAllAndRender();
                this.recordPortfolioImport('checkup_csv_load', parsed.kind, assigned.length);

                const partialNote = mergeSummary.partialEarlierSchemesCount > 0
                    ? ` ${mergeSummary.partialEarlierSchemesCount} fund(s) had earlier pre-Tradebook units kept separate as undated balance so corpus stays exact.`
                    : '';
                this.setStatusBanner(
                    `Reconciled Tradebook dates onto ${mergeSummary.matchedSchemesCount} existing Holdings fund(s) while keeping live Console values exact.${partialNote}`,
                    'success'
                );
                return;
            }

            this.schemes = (!mergeExisting || this.isDemoMode) ? assigned : [...this.schemes, ...assigned];
            this.isDemoMode = false;
            this.syncBucketCorpusFromPortfolio();
            this.recomputeAllAndRender();
            this.recordPortfolioImport('checkup_csv_load', parsed.kind, assigned.length);
            this.setStatusBanner(
                `Loaded ${assigned.length} funds with purchase dates from Tradebook (valued at last trade NAV — drop your Console Holdings CSV/XLSX and merge, or load Holdings first, for today's live value).`,
                'info'
            );
            return;
        }

        this.schemes = (!mergeExisting || this.isDemoMode) ? assigned : [...this.schemes, ...assigned];
        this.isDemoMode = false;
        this.syncBucketCorpusFromPortfolio();
        this.recomputeAllAndRender();
        this.recordPortfolioImport('checkup_csv_load', parsed.kind, assigned.length);

        const sheetNote = parsed.sheetUsed ? ` from sheet "${parsed.sheetUsed}"` : '';
        const equityNote = parsed.skippedNonMfCount > 0 ? ` (${parsed.skippedNonMfCount} equity stock row(s) skipped)` : '';
        const dateNote = !parsed.hasPurchaseDates
            ? ' Fee & Cash Cushion check-ups are ready; add a Tradebook or CAS PDF for XIRR & tax-harvest dates.'
            : '';

        this.setStatusBanner(
            `Loaded ${assigned.length} Mutual Fund(s)${sheetNote} for ${ownerLabel}${equityNote} (${this.schemes.length} total) on this device.${dateNote}`,
            parsed.hasPurchaseDates ? 'success' : 'info'
        );
    }

    private bindCasUploadAndEntry(): void {
        const manualDateInput = document.getElementById('manual-fund-date') as HTMLInputElement | null;
        if (manualDateInput && !manualDateInput.value) {
            manualDateInput.value = new Date(Date.now() - 550 * 86400000).toISOString().slice(0, 10);
        }
        const fileInput = document.getElementById('cas-pdf-file-input') as HTMLInputElement | null;
        const dropZone = document.getElementById('cas-drop-zone');
        const passwordForm = document.getElementById('cas-password-row');
        const passwordInput = document.getElementById('cas-pdf-password') as HTMLInputElement | null;
        const unlockBtn = document.getElementById('cas-unlock-pdf-btn');

        const handlePdfFile = async (file: File) => {
            const { ownerLabel, mergeExisting } = this.getOwnerAndMergeFlags();
            const lowerName = file.name.toLowerCase();

            if (BrokerReportParser.isLegacyBinaryXlsFile(lowerName)) {
                this.setStatusBanner(
                    'Legacy .xls files cannot be read directly. Please open this file in Excel or Google Sheets and save it as .xlsx or .csv, then drop it here.',
                    'error'
                );
                return;
            }

            if (!lowerName.endsWith('.pdf') && !lowerName.endsWith('.csv') && !lowerName.endsWith('.xlsx')) {
                this.setStatusBanner('Please select a CAS PDF (.pdf) or a broker CSV / Excel (.csv, .xlsx) report.', 'error');
                return;
            }

            if (lowerName.endsWith('.csv')) {
                try {
                    const text = await file.text();
                    const parsedCsv = BrokerReportParser.parseBrokerCsvText(text, {
                        brokerSource: this.activeBrokerSource,
                    });
                    this.applyBrokerParseResult(parsedCsv, ownerLabel, mergeExisting);
                } catch {
                    this.showOfflineRetryControl();
                    this.setStatusBanner('Could not read this CSV file on your device. Retry offline setup if browser scripts failed to load.', 'error');
                }
                return;
            }

            if (lowerName.endsWith('.xlsx')) {
                this.setStatusBanner('Reading Excel (.xlsx) workbook on your device...', 'info');
                try {
                    const buffer = await file.arrayBuffer();
                    const parsedXlsx = await BrokerReportParser.readXlsxBuffer(buffer, {
                        brokerSource: this.activeBrokerSource,
                    });
                    this.applyBrokerParseResult(parsedXlsx, ownerLabel, mergeExisting);
                } catch {
                    this.showOfflineRetryControl();
                    this.setStatusBanner('Could not load the local Excel reader offline. Click "Retry Offline Setup" above and try again.', 'error');
                }
                return;
            }

            const buffer = await file.arrayBuffer();
            this.lastPdfBuffer = buffer;
            await this.tryParsePdf(buffer, passwordInput?.value || undefined, passwordForm, ownerLabel, mergeExisting);
        };

        document.getElementById('cas-clear-all-btn')?.addEventListener('click', () => {
            this.isDemoMode = true;
            this.demoPortfolioLabel = '₹75L Regular Mix';
            this.schemes = CasParserEngine.buildSamplePortfolio('pre_retiree_regular');
            this.syncBucketCorpusFromPortfolio();
            this.recomputeAllAndRender();
            this.setStatusBanner('Reset to sample ₹75 Lakh mutual fund portfolio.', 'info');
        });

        fileInput?.addEventListener('change', () => {
            const f = fileInput.files?.[0];
            if (f) {
                void handlePdfFile(f);
                fileInput.value = '';
            }
        });

        dropZone?.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('border-emerald-500', 'bg-emerald-50/60');
        });
        dropZone?.addEventListener('dragleave', () => {
            dropZone.classList.remove('border-emerald-500', 'bg-emerald-50/60');
        });
        dropZone?.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('border-emerald-500', 'bg-emerald-50/60');
            const f = e.dataTransfer?.files?.[0];
            if (f) void handlePdfFile(f);
        });

        unlockBtn?.addEventListener('click', () => {
            if (this.lastPdfBuffer) {
                const ownerLabel = (document.getElementById('cas-owner-select') as HTMLSelectElement | null)?.value || 'Self';
                const mergeExisting = (document.getElementById('cas-merge-toggle') as HTMLInputElement | null)?.checked ?? false;
                void this.tryParsePdf(this.lastPdfBuffer, passwordInput?.value || undefined, passwordForm, ownerLabel, mergeExisting);
            }
        });

        const toggleImportDrawer = (forceOpen?: boolean) => {
            const drawer = document.getElementById('checkup-import-drawer');
            const toggleBtn = document.getElementById('checkup-toggle-import-drawer-btn');
            if (!drawer) return;
            const wasHidden = drawer.classList.contains('hidden');
            const shouldOpen = forceOpen !== undefined ? forceOpen : wasHidden;
            drawer.classList.toggle('hidden', !shouldOpen);
            if (toggleBtn) {
                toggleBtn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
                toggleBtn.textContent = shouldOpen ? 'How to export? ▴' : 'How to export? ▾';
            }
            if (shouldOpen && wasHidden) {
                AnalyticsService.trackGa4Event('checkup_import_open', {
                    broker_source: this.activeBrokerSource,
                });
            }
        };

        document.getElementById('checkup-toggle-import-drawer-btn')?.addEventListener('click', () => {
            toggleImportDrawer();
        });

        document.getElementById('checkup-header-import-btn')?.addEventListener('click', () => {
            this.switchTab('cas');
            toggleImportDrawer(true);
            document.getElementById('checkup-offline-bar')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });

        // Quick sample presets
        const sampleLabels: Record<'pre_retiree_regular' | 'ltcg_harvester' | 'nri_rnor_swp', string> = {
            pre_retiree_regular: '₹75L Regular Mix',
            ltcg_harvester: '₹50L Direct Plan',
            nri_rnor_swp: '₹2 Cr NRI SWP',
        };
        document.querySelectorAll<HTMLButtonElement>('[data-checkup-sample]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const key = btn.dataset.checkupSample as 'pre_retiree_regular' | 'ltcg_harvester' | 'nri_rnor_swp';
                this.isDemoMode = true;
                this.demoPortfolioLabel = sampleLabels[key] || 'Sample';
                this.expandedSchemeIds.clear();
                this.schemes = CasParserEngine.buildSamplePortfolio(key);
                this.syncBucketCorpusFromPortfolio();
                this.recomputeAllAndRender();
                document.getElementById('checkup-sample-dropdown')?.removeAttribute('open');
                AnalyticsService.sendFunnelEvent('checkup_sample_load');
                AnalyticsService.trackGa4Event('checkup_sample_switch', {
                    sample_key: key,
                });
                this.setStatusBanner('Loaded sample mutual fund portfolio locally.', 'success');
            });
        });

        // Add custom fund form
        const addBtn = document.getElementById('manual-add-fund-btn');
        addBtn?.addEventListener('click', () => {
            const { ownerLabel } = this.getOwnerAndMergeFlags();
            const nameEl = document.getElementById('manual-fund-name') as HTMLInputElement | null;
            const planEl = document.getElementById('manual-fund-plan') as HTMLSelectElement | null;
            const catEl = document.getElementById('manual-fund-cat') as HTMLSelectElement | null;
            const costEl = document.getElementById('manual-fund-cost') as HTMLInputElement | null;
            const valEl = document.getElementById('manual-fund-value') as HTMLInputElement | null;
            const dateEl = document.getElementById('manual-fund-date') as HTMLInputElement | null;

            const fundName = (nameEl?.value || '').trim() || `Mutual Fund #${this.schemes.length + 1}`;
            const investedCost = Math.max(1000, parseFloat(costEl?.value || '0') || 100000);
            const currentValue = Math.max(1000, parseFloat(valEl?.value || '0') || 140000);
            const row: CsvHoldingRow = {
                fundName,
                plan: (planEl?.value as PlanKind) || 'regular',
                category: (catEl?.value as AssetCategory) || 'equity',
                investedCost,
                currentValue,
                purchaseDate: dateEl?.value || new Date(Date.now() - 550 * 86400000).toISOString().slice(0, 10),
            };

            const created = CasParserEngine.assignOwnerLabel(
                CasParserEngine.fromManualRows([row]),
                ownerLabel,
                `manual-${Date.now()}`
            );
            this.schemes = this.isDemoMode ? created : [...this.schemes, ...created];
            this.isDemoMode = false;
            this.syncBucketCorpusFromPortfolio();
            this.recomputeAllAndRender();
            if (nameEl) nameEl.value = '';
            AnalyticsService.sendFunnelEvent('checkup_csv_load');
            AnalyticsService.trackGa4Event('checkup_csv_load', {
                source_format: 'manual_entry',
                scheme_count: this.schemes.length,
            });
            this.setStatusBanner(`Added "${fundName}" for ${ownerLabel} to your private browser check-up.`, 'success');
        });

        // Paste CSV quick import
        document.getElementById('import-csv-text-btn')?.addEventListener('click', () => {
            const { ownerLabel, mergeExisting } = this.getOwnerAndMergeFlags();
            const textarea = document.getElementById('csv-paste-input') as HTMLTextAreaElement | null;
            const text = textarea?.value.trim() || '';
            if (!text) return;
            const parsed = BrokerReportParser.parseBrokerCsvText(text, {
                brokerSource: this.activeBrokerSource,
            });
            this.applyBrokerParseResult(parsed, ownerLabel, mergeExisting);
        });

        // Toggle Regular/Direct plan inline, remove scheme, or expand inline lots
        document.getElementById('checkup-schemes-tbody')?.addEventListener('click', (e) => {
            const targetEl = e.target as HTMLElement;
            const toggleBtn = targetEl.closest<HTMLButtonElement>('[data-toggle-plan]');
            if (toggleBtn) {
                const id = toggleBtn.dataset.togglePlan;
                this.schemes = this.schemes.map((s) => (
                    s.id === id
                        ? CasParserEngine.toggleSchemePlan(s, s.plan === 'regular' ? 'direct' : 'regular')
                        : s
                ));
                this.recomputeAllAndRender();
                return;
            }

            const removeBtn = targetEl.closest<HTMLButtonElement>('[data-remove-scheme]');
            if (removeBtn) {
                const id = removeBtn.dataset.removeScheme;
                if (id) this.expandedSchemeIds.delete(id);
                this.schemes = this.schemes.filter((s) => s.id !== id);
                if (this.schemes.length === 0) {
                    this.isDemoMode = true;
                    this.demoPortfolioLabel = '₹75L Regular Mix';
                    this.schemes = CasParserEngine.buildSamplePortfolio('pre_retiree_regular');
                }
                this.syncBucketCorpusFromPortfolio();
                this.recomputeAllAndRender();
                return;
            }

            const rowEl = targetEl.closest<HTMLTableRowElement>('[data-scheme-row]');
            if (rowEl && !targetEl.closest('button, a')) {
                const schemeId = rowEl.dataset.schemeRow;
                if (schemeId) {
                    if (this.expandedSchemeIds.has(schemeId)) {
                        this.expandedSchemeIds.delete(schemeId);
                    } else {
                        this.expandedSchemeIds.add(schemeId);
                    }
                    renderCheckupSchemesTable(this.buildRenderState());
                }
            }
        });
    }

    private async tryParsePdf(
        buffer: ArrayBuffer,
        password: string | undefined,
        passwordRow: HTMLElement | null,
        ownerLabel: string = 'Self',
        mergeExisting: boolean = false
    ): Promise<void> {
        this.setStatusBanner('Reading your PDF on this device (nothing uploaded)...', 'info');
        let result;
        try {
            result = await CasParserEngine.parseCasPdfBuffer(buffer, password, (page, total) => {
                this.setStatusBanner(`Reading CAS page ${page} of ${total} on your device...`, 'info');
            }, ownerLabel);
        } catch {
            this.showOfflineRetryControl();
            this.setStatusBanner('Unable to initialise the local PDF reader. Click "Retry Offline Setup" above and try again.', 'error');
            return;
        }

        if (result.status === 'needs_password' || result.status === 'wrong_password') {
            passwordRow?.classList.remove('hidden');
            this.setStatusBanner(result.errorMessage || 'PDF password required.', 'error');
            return;
        }

        if (result.status !== 'ok') {
            this.showOfflineRetryControl();
            this.setStatusBanner(result.errorMessage || 'Unable to read this PDF.', 'error');
            return;
        }

        passwordRow?.classList.add('hidden');
        this.schemes = (!mergeExisting || this.isDemoMode) ? result.schemes : [...this.schemes, ...result.schemes];
        this.isDemoMode = false;
        this.syncBucketCorpusFromPortfolio();
        this.recomputeAllAndRender();
        this.recordPortfolioImport('checkup_cas_parse', 'cas_pdf', result.schemes.length);
        this.setStatusBanner(`Parsed ${result.schemes.length} schemes for ${ownerLabel} from ${result.pageCount} pages offline (${this.schemes.length} total tracked).`, 'success');
    }

    private recordPortfolioImport(
        funnelEvent: 'checkup_cas_parse' | 'checkup_csv_load',
        sourceFormat: string,
        schemeCount: number
    ): void {
        AnalyticsService.sendFunnelEvent(funnelEvent);
        AnalyticsService.trackGa4Event('cas_parsed', {
            source_format: sourceFormat,
            scheme_count: schemeCount,
        });
        if (funnelEvent === 'checkup_csv_load') {
            AnalyticsService.trackGa4Event('checkup_csv_load', {
                source_format: sourceFormat,
                scheme_count: schemeCount,
            });
        }
    }

    private bindTaxControls(): void {
        const splitToggle = document.getElementById('tax-two-fy-toggle') as HTMLInputElement | null;
        const cessToggle = document.getElementById('tax-cess-toggle') as HTMLInputElement | null;
        const alreadyBookedInput = document.getElementById('tax-already-booked-input') as HTMLInputElement | null;

        splitToggle?.addEventListener('change', () => {
            this.includeTwoFySplit = splitToggle.checked;
            this.recomputeAllAndRender();
        });

        cessToggle?.addEventListener('change', () => {
            this.includeCess = cessToggle.checked;
            this.recomputeAllAndRender();
        });

        alreadyBookedInput?.addEventListener('input', () => {
            const parsed = parseFloat(alreadyBookedInput.value || '0');
            this.alreadyBookedLtcgInr = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
            this.recomputeAllAndRender();
        });

        document.getElementById('download-tax-excel-btn')?.addEventListener('click', () => {
            void this.triggerExcelDownload('download-tax-excel-btn');
        });
        document.getElementById('download-bucket-excel-btn')?.addEventListener('click', () => {
            void this.triggerExcelDownload('download-bucket-excel-btn');
        });
    }

    private async triggerExcelDownload(btnId: string): Promise<void> {
        const btn = document.getElementById(btnId) as HTMLButtonElement | null;
        const origText = btn?.textContent || '';
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Building .xlsx pack...';
        }
        try {
            await CheckupExcelExporter.downloadWorkbook({
                summary: this.summary,
                schemes: this.schemes,
                taxPlan: this.taxPlan,
                threeBucket: this.threeBucket,
                fdVsSwp: this.fdVsSwp,
            });
        } catch {
            this.showOfflineRetryControl();
            this.setStatusBanner('Could not generate the Excel (.xlsx) workbook offline. Click "Retry Offline Setup" above and try again.', 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = origText;
            }
        }
    }

    private bindThreeBucketControls(): void {
        ['bucket-corpus-input', 'bucket-withdrawal-input', 'bucket-years-input', 'bucket-inflation-input'].forEach((id) => {
            document.getElementById(id)?.addEventListener('input', () => {
                this.recomputeAllAndRender();
            });
        });

        document.querySelectorAll<HTMLButtonElement>('[data-crash-scenario]').forEach((btn) => {
            btn.addEventListener('click', () => {
                this.crashScenario = (btn.dataset.crashScenario as CrashScenario) || 'year1_crash';
                document.querySelectorAll<HTMLButtonElement>('[data-crash-scenario]').forEach((b) => {
                    const active = b === btn;
                    b.setAttribute('aria-pressed', active ? 'true' : 'false');
                    b.className = active
                        ? 'px-3 py-1.5 rounded-xl bg-amber-600 text-white font-extrabold text-caption shadow-flat cursor-pointer transition-all'
                        : 'px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 font-bold text-caption shadow-flat cursor-pointer transition-all';
                });
                this.recomputeAllAndRender();
            });
        });

        document.querySelectorAll<HTMLButtonElement>('[data-cushion-years]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const yrs = parseInt(btn.dataset.cushionYears || '3', 10);
                if (!Number.isFinite(yrs)) return;
                this.bucket1Years = yrs;
                document.querySelectorAll<HTMLButtonElement>('[data-cushion-years]').forEach((b) => {
                    const active = b === btn;
                    b.setAttribute('aria-pressed', active ? 'true' : 'false');
                    b.className = active
                        ? 'px-2.5 py-1 rounded-xl bg-emerald-600 text-white font-extrabold text-caption shadow-flat cursor-pointer'
                        : 'px-2.5 py-1 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 font-bold text-caption shadow-flat cursor-pointer';
                });
                this.recomputeAllAndRender();
            });
        });

        document.getElementById('sync-corpus-to-buckets-btn')?.addEventListener('click', () => {
            this.syncBucketCorpusFromPortfolio();
            this.recomputeAllAndRender();
        });

        document.querySelectorAll<HTMLButtonElement>('[data-fd-slab]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const slab = parseInt(btn.dataset.fdSlab || '30', 10);
                if (!Number.isFinite(slab)) return;
                this.fdTaxSlabPct = slab;
                document.querySelectorAll<HTMLButtonElement>('[data-fd-slab]').forEach((b) => {
                    const active = b === btn;
                    b.setAttribute('aria-pressed', active ? 'true' : 'false');
                    b.className = active
                        ? 'px-2.5 py-1 rounded-xl bg-indigo-600 text-white text-caption font-extrabold shadow-flat cursor-pointer'
                        : 'px-2.5 py-1 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-caption font-bold cursor-pointer';
                });
                this.recomputeAllAndRender();
            });
        });

        ['fd-rate-input', 'swp-rate-input'].forEach((id) => {
            document.getElementById(id)?.addEventListener('input', () => {
                this.recomputeAllAndRender();
            });
        });
    }

    private syncBucketCorpusFromPortfolio(): void {
        const total = this.schemes.reduce((acc, s) => acc + s.currentValue, 0);
        const corpusInput = document.getElementById('bucket-corpus-input') as HTMLInputElement | null;
        if (corpusInput && total > 10000) {
            corpusInput.value = String(Math.round(total));
        }
    }

    private bindAdvisorChecklist(): void {
        document.querySelectorAll<HTMLInputElement>('[data-advisor-signal]').forEach((checkbox) => {
            checkbox.addEventListener('change', () => {
                const key = checkbox.dataset.advisorSignal || '';
                if (checkbox.checked) {
                    this.advisorCheckedSignals.add(key);
                } else {
                    this.advisorCheckedSignals.delete(key);
                }
                this.renderAdvisorVerdict();
            });
        });

        this.renderAdvisorVerdict();
    }

    private showOfflineRetryControl(): void {
        const preloadBtn = document.getElementById('checkup-preload-offline-btn') as HTMLButtonElement | null;
        if (!preloadBtn) return;
        preloadBtn.textContent = 'Retry Offline Setup';
        preloadBtn.hidden = false;
        preloadBtn.classList.remove('hidden');
        preloadBtn.style.display = '';
    }

    private hideOfflineRetryControl(): void {
        const preloadBtn = document.getElementById('checkup-preload-offline-btn') as HTMLButtonElement | null;
        if (!preloadBtn) return;
        preloadBtn.hidden = true;
        preloadBtn.classList.add('hidden');
        preloadBtn.style.display = 'none';
    }

    private bindOfflineReadiness(): void {
        const pill = document.getElementById('checkup-offline-pill');
        const preloadBtn = document.getElementById('checkup-preload-offline-btn') as HTMLButtonElement | null;
        let enginesWarmed = false;

        const refreshOnlinePill = () => {
            if (!pill) return;
            const online = typeof navigator === 'undefined' ? true : navigator.onLine;
            const dotClass = online ? 'bg-emerald-500' : 'bg-amber-500';
            const label = !online
                ? 'Wi-Fi Off'
                : (enginesWarmed ? 'Ready Offline' : 'On-Device');
            pill.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${dotClass}"></span><span>${label}</span>`;
            if (!online || enginesWarmed) {
                this.hideOfflineRetryControl();
            }
        };

        this.hideOfflineRetryControl();
        window.addEventListener('online', refreshOnlinePill);
        window.addEventListener('offline', refreshOnlinePill);

        const runWarmup = async (isUserInitiated: boolean = false) => {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                this.hideOfflineRetryControl();
                return;
            }
            if (isUserInitiated && preloadBtn) {
                preloadBtn.disabled = true;
                preloadBtn.textContent = 'Preparing tools...';
            }
            const ok = await CasParserEngine.warmOfflineEngines();
            enginesWarmed = ok;
            refreshOnlinePill();
            if (preloadBtn) {
                preloadBtn.disabled = false;
                if (ok || !isUserInitiated || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
                    this.hideOfflineRetryControl();
                } else {
                    this.showOfflineRetryControl();
                }
            }
        };

        this.runOfflineWarmup = runWarmup;

        preloadBtn?.addEventListener('click', () => {
            if (this.runOfflineWarmup) {
                void this.runOfflineWarmup(true);
            }
        });

        refreshOnlinePill();
        // Warm offline PDF/XLSX bundles quietly after initial paint without surfacing retry chrome on passive warmup
        setTimeout(() => {
            void runWarmup(false);
        }, 1200);
    }

    private renderAdvisorVerdict(): void {
        const verdictEl = document.getElementById('advisor-readiness-verdict');
        if (!verdictEl) return;

        const score = this.advisorCheckedSignals.size;
        if (score === 0) {
            verdictEl.textContent = 'DIY Friendly: Your current setup looks straightforward. Our free calculators and Check-up tools cover your core fee, tax, and cash cushion needs.';
            verdictEl.className = 'p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-ui-xs font-bold text-emerald-900';
        } else if (score === 1) {
            verdictEl.textContent = 'Mostly DIY — Optional Second Opinion: One specialized factor flagged. Use the 7-point checklist below if you ever interview a flat-fee SEBI RIA.';
            verdictEl.className = 'p-3 rounded-xl bg-amber-50 border border-amber-200 text-ui-xs font-bold text-amber-900';
        } else {
            verdictEl.textContent = `One-Time Fee-Only Check-up Recommended (${score} complexity factors checked): A flat-fee SEBI Registered Investment Adviser (no commissions) can pay for themselves cleanly.`;
            verdictEl.className = 'p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-ui-xs font-bold text-indigo-950';
        }
    }

    private recomputeAllAndRender(): void {
        this.summary = CasParserEngine.summarizePortfolio(this.schemes);
        this.taxPlan = TaxHarvestLotEngine.buildHarvestPlan(
            this.schemes,
            this.includeTwoFySplit,
            this.includeCess,
            this.alreadyBookedLtcgInr
        );

        const readNum = (id: string, fallback: number, allowZero: boolean = false): number => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            const parsed = parseFloat(el?.value || '');
            if (!Number.isFinite(parsed)) return fallback;
            return allowZero ? (parsed >= 0 ? parsed : fallback) : (parsed > 0 ? parsed : fallback);
        };

        const corpusInr = readNum('bucket-corpus-input', Math.max(500000, this.summary.totalCorpusInr || 7500000));
        const monthlyWithdrawalInr = readNum('bucket-withdrawal-input', 48750);
        const years = readNum('bucket-years-input', 20);
        const inflationPct = readNum('bucket-inflation-input', 6, true);

        this.threeBucket = ThreeBucketEngine.simulate({
            corpusInr,
            monthlyWithdrawalInr,
            years,
            inflationPct,
            bucket1Years: this.bucket1Years,
            crashScenario: this.crashScenario,
        });

        this.fdVsSwp = FdVsSwpEngine.compare({
            corpusInr,
            monthlyWithdrawalInr,
            years,
            inflationPct,
            fdRatePct: readNum('fd-rate-input', 7.0),
            swpRatePct: readNum('swp-rate-input', 10.5),
            taxSlabPct: this.fdTaxSlabPct,
        });

        const renderState = this.buildRenderState();

        renderCheckupSummaryCards(renderState);
        renderCheckupSchemesTable(renderState);
        renderCheckupTaxPanel(renderState);
        renderCheckupThreeBucketPanel(renderState);
        renderCheckupFdVsSwpPanel(renderState);
    }

    private buildRenderState(): CheckupRenderState {
        return {
            formatter: this.formatter,
            schemes: this.schemes,
            summary: this.summary,
            taxPlan: this.taxPlan,
            threeBucket: this.threeBucket,
            fdVsSwp: this.fdVsSwp,
            isDemoMode: this.isDemoMode,
            demoPortfolioLabel: this.demoPortfolioLabel,
            expandedSchemeIds: this.expandedSchemeIds,
            bucket1Years: this.bucket1Years,
            crashScenario: this.crashScenario,
        };
    }

    private setStatusBanner(message: string, kind: 'success' | 'error' | 'info'): void {
        setCheckupStatusBanner(message, kind);
    }
}
