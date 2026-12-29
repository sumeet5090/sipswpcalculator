import { CurrencyFormatter } from '../CurrencyHelper.ts';
import { CasParserEngine, type CsvHoldingRow } from '../engines/CasParserEngine.ts';
import { BrokerReportParser, type BrokerParseResult } from '../engines/BrokerReportParser.ts';
import type { AssetCategory, BrokerSource, ParsedFundScheme, PlanKind, PortfolioFeeSummary } from '../engines/CheckupTypes.ts';
import { TaxHarvestLotEngine, type TaxHarvestPlanResult } from '../engines/TaxHarvestLotEngine.ts';
import { ThreeBucketEngine, type CrashScenario, type ThreeBucketPlanResult } from '../engines/ThreeBucketEngine.ts';
import { FdVsSwpEngine, type FdVsSwpResult } from '../engines/FdVsSwpEngine.ts';
import { XirrEngine } from '../engines/XirrEngine.ts';
import { CheckupExcelExporter } from './CheckupExcelExporter.ts';
import { StudioClientOutputController } from './StudioClientOutputController.ts';
import { bindAdvisorPackWaitlists } from '../helpers/ExportLeadPrompt.ts';
import { AnalyticsService } from '../AnalyticsLogger.ts';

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

interface BrokerGuideConfig {
    title: string;
    formats: string;
    dropTitle: string;
    dropSub: string;
    steps: Array<{ lead: string; strong: string; tail: string }>;
}

const BROKER_EXPORT_GUIDES: Record<BrokerSource, BrokerGuideConfig> = {
    coin: {
        title: 'Zerodha Coin via Console (Holdings & Tradebook)',
        formats: 'CSV / XLSX / CDSL CAS',
        dropTitle: 'Select Zerodha Console Holdings or Tradebook (CSV / .xlsx)',
        dropSub: 'Skips equity stocks automatically & keeps exact Coin Direct totals',
        steps: [
            { lead: 'Open ', strong: 'Zerodha Console -> Portfolio -> Holdings', tail: ' and filter Mutual Funds.' },
            { lead: 'Click ', strong: 'Download CSV (or .xlsx)', tail: '. Optional: also export Reports -> Tradebook (Mutual Funds) for exact buy dates.' },
            { lead: 'Drop the file below — ', strong: 'equity stocks are skipped automatically', tail: ' if included.' },
        ],
    },
    groww: {
        title: 'Groww Holdings Report or CDSL / CAMS CAS PDF',
        formats: 'CSV / XLSX / CAS PDF',
        dropTitle: 'Select Groww Holdings CSV / .xlsx or CAS PDF',
        dropSub: 'Supports Groww Holdings reports and CDSL e-CAS / MFCentral PDFs',
        steps: [
            { lead: 'Open ', strong: 'Groww -> Reports -> Mutual Fund Holdings (.csv / .xlsx)', tail: ' or open your monthly CDSL e-CAS / MFCentral / CAMS CAS PDF.' },
            { lead: 'If exporting a CAS PDF, choose ', strong: 'Detailed Statement', tail: ' so buy dates are included for FIFO tax harvesting.' },
            { lead: 'Drop the CSV, .xlsx, or PDF below — ', strong: 'everything stays on your device', tail: '.' },
        ],
    },
    angel: {
        title: 'Angel One Demat / SoA Funds (CDSL e-CAS or Holdings)',
        formats: 'CAS PDF / CSV / XLSX',
        dropTitle: 'Select CDSL e-CAS / CAMS PDF or Angel One Holdings CSV',
        dropSub: 'Unlock password-protected CDSL e-CAS locally (PAN in CAPITALS)',
        steps: [
            { lead: 'Open your monthly ', strong: 'CDSL e-CAS PDF email', tail: ' (Demat funds) or download a CAMS / KFintech / MFCentral CAS PDF or Angel One Holdings CSV.' },
            { lead: 'Pick ', strong: 'Detailed Statement', tail: ' across all folios wherever possible so purchase dates are included.' },
            { lead: 'Drop the PDF (unlock with your ', strong: 'PAN in CAPITALS', tail: ') or CSV / .xlsx below.' },
        ],
    },
    cas: {
        title: 'All Brokers via CAS PDF (CAMS / KFintech / CDSL)',
        formats: 'CAS PDF / CSV / XLSX',
        dropTitle: 'Select CAS PDF, CSV, or Excel (.xlsx)',
        dropSub: 'Supports CAMS, KFintech, CDSL e-CAS PDFs, Zerodha Coin & Groww reports',
        steps: [
            { lead: 'Visit ', strong: 'CAMS Online, KFintech, or MFCentral', tail: ' (or open your monthly CDSL / NSDL e-CAS email).' },
            { lead: 'Choose ', strong: 'Detailed Statement', tail: ' across all mutual fund folios so buy dates are included for tax harvesting.' },
            { lead: 'Select the PDF below (or drop a broker ', strong: 'CSV / XLSX export', tail: ') — stays on your device.' },
        ],
    },
};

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
                    this.renderSchemesTable();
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

        this.renderSummaryCards();
        this.renderSchemesTable();
        this.renderTaxPanel();
        this.renderThreeBucketPanel();
        this.renderFdVsSwpPanel();
    }

    private renderSummaryCards(): void {
        const demoBanner = document.getElementById('checkup-demo-banner');
        const demoBannerText = document.getElementById('checkup-demo-banner-text');
        if (demoBanner) {
            demoBanner.hidden = false;
            demoBanner.classList.remove('hidden');
            const dot = demoBanner.querySelector<HTMLSpanElement>('span');
            if (this.isDemoMode) {
                demoBanner.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-300/80 text-micro font-bold text-amber-950';
                if (dot) dot.className = 'w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0';
                if (demoBannerText) {
                    demoBannerText.textContent = `Demo: ${this.demoPortfolioLabel}`;
                }
            } else {
                demoBanner.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-micro font-bold text-emerald-900';
                if (dot) dot.className = 'w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0';
                if (demoBannerText) {
                    demoBannerText.textContent = 'Your Portfolio';
                }
            }
        }

        const setTxt = (id: string, val: string) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setTxt('checkup-total-corpus', this.formatter.formatExactUnderLakh(this.summary.totalCorpusInr));
        setTxt(
            'checkup-corpus-sub',
            `Invested ${this.formatter.formatExactUnderLakh(this.summary.totalInvestedInr)} • ${this.summary.schemeCount} Fund${this.summary.schemeCount === 1 ? '' : 's'}`
        );

        const profitEl = document.getElementById('checkup-total-profit');
        if (profitEl) {
            const profitSign = this.summary.totalProfitInr >= 0 ? '+' : '';
            profitEl.textContent = `${profitSign}${this.formatter.formatExactUnderLakh(this.summary.totalProfitInr)}`;
            profitEl.className = `text-heading-sm sm:text-heading-md font-extrabold font-financial-mono mt-1 ${
                this.summary.totalProfitInr >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`;
        }

        const growthPctStr = this.summary.hasUndatedHoldings && this.summary.portfolioXirrPct === null
            ? 'Yearly growth needs buy dates'
            : `${XirrEngine.formatPct(this.summary.portfolioXirrPct)} Yearly Growth`;
        setTxt('checkup-xirr-val', growthPctStr);

        const extraFeeEl = document.getElementById('checkup-extra-fee');
        if (extraFeeEl) {
            extraFeeEl.textContent = this.summary.annualExtraFeeInr > 0
                ? `-${this.formatter.formatExactUnderLakh(this.summary.annualExtraFeeInr)}/yr`
                : '₹0/yr';
            extraFeeEl.className = `text-heading-sm sm:text-heading-md font-extrabold font-financial-mono mt-1 ${
                this.summary.annualExtraFeeInr > 0 ? 'text-amber-800' : 'text-emerald-700'
            }`;
        }
        setTxt(
            'checkup-extra-fee-sub',
            this.summary.annualExtraFeeInr > 0
                ? `10Y impact: ${this.formatter.formatExactUnderLakh(this.summary.tenYearFeeImpactInr)}`
                : 'All tracked funds are Direct plans'
        );

        setTxt('checkup-tax-saved', `+${this.formatter.formatExactUnderLakh(this.taxPlan.indicativeTaxSavedInr)}`);
        setTxt(
            'checkup-tax-saved-sub',
            this.taxPlan.recommendedHarvestedGainInr > 0
                ? `On ${this.formatter.formatExactUnderLakh(this.taxPlan.recommendedHarvestedGainInr)} gain • Sec 198`
                : '₹1.25 Lakh tax-free (Sec 198)'
        );

        setTxt('checkup-cushion-val', `${this.threeBucket.monthsSafeCashCushion.toFixed(0)} Months`);

        const datelessWarnEl = document.getElementById('checkup-dateless-warning');
        if (datelessWarnEl) {
            if (this.summary.hasUndatedHoldings) {
                datelessWarnEl.textContent = 'Holdings file loaded without buy dates: Regular-plan fee and Cash Cushion figures are exact, while Yearly Growth (XIRR) and >12-month LTCG tax-harvesting require adding a Coin Tradebook CSV/XLSX or a Detailed CAS PDF.';
                datelessWarnEl.classList.remove('hidden');
            } else {
                datelessWarnEl.classList.add('hidden');
            }
        }
    }

    private renderSchemesTable(): void {
        const countEl = document.getElementById('checkup-holdings-count');
        if (countEl) countEl.textContent = String(this.schemes.length);

        const tbody = document.getElementById('checkup-schemes-tbody');
        if (!tbody) return;
        tbody.replaceChildren();

        this.schemes.forEach((s) => {
            const isExpanded = this.expandedSchemeIds.has(s.id);
            const tr = document.createElement('tr');
            tr.dataset.schemeRow = s.id;
            tr.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
            tr.className = 'border-b border-slate-100 hover:bg-slate-50/80 cursor-pointer transition-colors';

            const profit = s.currentValue - s.investedCost;
            const profitPct = s.investedCost > 0 ? (profit / s.investedCost) * 100 : 0;

            // 1. Mutual Fund + metadata + expand indicator
            const tdName = document.createElement('td');
            tdName.className = 'py-3 px-3 min-w-[200px]';
            const titleRow = document.createElement('div');
            titleRow.className = 'flex items-center gap-1.5 text-ui-xs font-bold text-slate-900';
            const chevSpan = document.createElement('span');
            chevSpan.className = 'text-micro text-slate-400 shrink-0';
            chevSpan.setAttribute('aria-hidden', 'true');
            chevSpan.textContent = isExpanded ? '▾' : '▸';
            const fundLabel = document.createElement('span');
            fundLabel.textContent = s.fundName;
            titleRow.append(chevSpan, fundLabel);

            const subFolio = document.createElement('div');
            subFolio.className = 'text-micro font-normal text-slate-500 pl-3.5 mt-0.5';
            const lotCountLabel = s.lots.length > 0 ? `${s.lots.length} lot${s.lots.length === 1 ? '' : 's'}` : 'Summary';
            subFolio.textContent = `${s.ownerLabel ? `${s.ownerLabel} • ` : ''}${s.folio} • ${s.category.toUpperCase()} • ${lotCountLabel}`;
            tdName.append(titleRow, subFolio);

            // 2. Plan badge
            const tdPlan = document.createElement('td');
            tdPlan.className = 'py-3 px-3 whitespace-nowrap';
            const badge = document.createElement('button');
            badge.type = 'button';
            badge.dataset.togglePlan = s.id;
            badge.title = 'Click to switch between Regular (Higher Fee) and Direct fee assumptions';
            badge.className = s.plan === 'regular'
                ? 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-micro font-extrabold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300/80 cursor-pointer transition-colors'
                : 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-micro font-extrabold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300/80 cursor-pointer transition-colors';
            badge.textContent = s.plan === 'regular' ? 'Regular ⇄' : 'Direct ⇄';
            tdPlan.appendChild(badge);

            // 3. Invested
            const tdInvested = document.createElement('td');
            tdInvested.className = 'py-3 px-3 text-right text-caption sm:text-ui-xs font-financial-mono text-slate-600 whitespace-nowrap';
            tdInvested.textContent = this.formatter.formatExactUnderLakh(s.investedCost);

            // 4. Current
            const tdValue = document.createElement('td');
            tdValue.className = 'py-3 px-3 text-right text-caption sm:text-ui-xs font-financial-mono font-bold text-slate-900 whitespace-nowrap';
            tdValue.textContent = this.formatter.formatExactUnderLakh(s.currentValue);

            // 5. Gain (Amount + %)
            const tdGain = document.createElement('td');
            tdGain.className = `py-3 px-3 text-right text-caption sm:text-ui-xs font-financial-mono font-bold whitespace-nowrap ${profit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`;
            tdGain.textContent = `${profit >= 0 ? '+' : ''}${this.formatter.formatExactUnderLakh(profit)}`;
            const tdGainPct = document.createElement('div');
            tdGainPct.className = 'text-micro font-normal opacity-85';
            tdGainPct.textContent = `${profitPct >= 0 ? '+' : ''}${profitPct.toFixed(1)}%`;
            tdGain.appendChild(tdGainPct);

            // 6. Yearly Growth (XIRR)
            const tdXirr = document.createElement('td');
            tdXirr.className = s.hasPurchaseDates === false
                ? 'py-3 px-3 text-right text-caption font-semibold text-slate-500 whitespace-nowrap'
                : 'py-3 px-3 text-right text-caption sm:text-ui-xs font-financial-mono font-bold text-slate-800 whitespace-nowrap';
            tdXirr.textContent = s.hasPurchaseDates === false ? 'Needs dates' : XirrEngine.formatPct(s.xirrPct);

            // 7. Extra Fee / yr
            const tdFee = document.createElement('td');
            tdFee.className = `py-3 px-3 text-right text-caption sm:text-ui-xs font-financial-mono font-extrabold whitespace-nowrap ${s.annualExtraFeeInr > 0 ? 'text-amber-800' : 'text-emerald-700'}`;
            tdFee.textContent = s.annualExtraFeeInr > 0
                ? `-${this.formatter.formatExactUnderLakh(s.annualExtraFeeInr)}/yr`
                : '₹0/yr';

            // 8. Quiet remove control
            const tdAction = document.createElement('td');
            tdAction.className = 'studio-no-print py-3 px-2 text-right whitespace-nowrap';
            const rmBtn = document.createElement('button');
            rmBtn.type = 'button';
            rmBtn.dataset.removeScheme = s.id;
            rmBtn.title = `Remove ${s.fundName}`;
            rmBtn.setAttribute('aria-label', `Remove ${s.fundName}`);
            rmBtn.className = 'text-caption font-bold text-slate-400 hover:text-rose-700 px-2 py-1 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors';
            rmBtn.textContent = '×';
            tdAction.appendChild(rmBtn);

            tr.append(tdName, tdPlan, tdInvested, tdValue, tdGain, tdXirr, tdFee, tdAction);
            tbody.appendChild(tr);

            if (isExpanded) {
                tbody.appendChild(this.buildLotDetailRow(s));
            }
        });
    }

    private buildLotDetailRow(scheme: ParsedFundScheme): HTMLTableRowElement {
        const detailTr = document.createElement('tr');
        detailTr.dataset.lotDetailRow = scheme.id;
        detailTr.className = 'bg-slate-50/75 border-b border-slate-200/80';

        const detailTd = document.createElement('td');
        detailTd.colSpan = 8;
        detailTd.className = 'px-4 py-3';

        if (scheme.hasPurchaseDates === false || scheme.lots.length === 0) {
            const msg = document.createElement('div');
            msg.className = 'text-caption text-slate-600';
            msg.textContent = `Closing balance: ${scheme.closingUnits.toFixed(3)} units @ NAV ₹${scheme.currentNav.toFixed(2)}. Add a Coin Tradebook CSV/XLSX or Detailed CAS PDF to view purchase dates & LTCG lot splits.`;
            detailTd.appendChild(msg);
            detailTr.appendChild(detailTd);
            return detailTr;
        }

        const innerTable = document.createElement('table');
        innerTable.className = 'w-full text-left border-collapse';

        const innerHead = document.createElement('thead');
        innerHead.innerHTML = `<tr class="text-micro font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
            <th class="py-1.5 pr-3">Purchase Date</th>
            <th class="py-1.5 px-2">Tax Status</th>
            <th class="py-1.5 px-2 text-right">Units</th>
            <th class="py-1.5 px-2 text-right">Buy NAV</th>
            <th class="py-1.5 px-2 text-right">Invested</th>
            <th class="py-1.5 px-2 text-right">Current</th>
            <th class="py-1.5 pl-2 text-right">Lot Gain</th>
        </tr>`;

        const innerBody = document.createElement('tbody');
        scheme.lots.forEach((lot) => {
            const lotTr = document.createElement('tr');
            lotTr.className = 'border-b border-slate-200/50 last:border-b-0 text-caption';

            const mkCell = (text: string, cls: string) => {
                const td = document.createElement('td');
                td.className = cls;
                td.textContent = text;
                return td;
            };

            const taxText = lot.isUndatedLot
                ? 'Undated'
                : (lot.category === 'debt'
                    ? `${lot.holdingDays}d • Debt`
                    : (lot.isLongTerm ? `${lot.holdingDays}d • LTCG` : `${lot.holdingDays}d • STCG`));

            const taxBadgeTd = document.createElement('td');
            taxBadgeTd.className = 'py-1.5 px-2';
            const badgeSpan = document.createElement('span');
            badgeSpan.className = lot.isLongTerm
                ? 'px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-micro font-bold'
                : 'px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-micro font-bold';
            badgeSpan.textContent = taxText;
            taxBadgeTd.appendChild(badgeSpan);

            lotTr.append(
                mkCell(lot.isUndatedLot ? 'Undated lot' : lot.purchaseDate, 'py-1.5 pr-3 font-financial-mono text-slate-700'),
                taxBadgeTd,
                mkCell(lot.units.toFixed(3), 'py-1.5 px-2 text-right font-financial-mono text-slate-700'),
                mkCell(`₹${lot.buyNav.toFixed(2)}`, 'py-1.5 px-2 text-right font-financial-mono text-slate-600'),
                mkCell(this.formatter.formatExactUnderLakh(lot.costValue), 'py-1.5 px-2 text-right font-financial-mono text-slate-700'),
                mkCell(this.formatter.formatExactUnderLakh(lot.currentValue), 'py-1.5 px-2 text-right font-financial-mono font-bold text-slate-900'),
                mkCell(
                    `${lot.gainInr >= 0 ? '+' : ''}${this.formatter.formatExactUnderLakh(lot.gainInr)}`,
                    `py-1.5 pl-2 text-right font-financial-mono font-bold ${lot.gainInr >= 0 ? 'text-emerald-700' : 'text-rose-700'}`
                )
            );
            innerBody.appendChild(lotTr);
        });

        innerTable.append(innerHead, innerBody);
        detailTd.appendChild(innerTable);
        detailTr.appendChild(detailTd);
        return detailTr;
    }

    private renderTaxPanel(): void {
        const setTxt = (id: string, val: string) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setTxt('tax-embedded-ltcg', this.formatter.formatExactUnderLakh(this.taxPlan.totalEmbeddedLtcgInr));
        setTxt('tax-harvest-amount', this.formatter.formatExactUnderLakh(this.taxPlan.recommendedSwitchAmountInr));
        setTxt('tax-harvest-gain', this.formatter.formatExactUnderLakh(this.taxPlan.recommendedHarvestedGainInr));
        setTxt('tax-harvest-saved', this.formatter.formatExactUnderLakh(this.taxPlan.indicativeTaxSavedInr));

        const ownerStrip = document.getElementById('tax-owner-breakdown-strip');
        if (ownerStrip) {
            if (this.taxPlan.ownerBreakdown.length > 1) {
                ownerStrip.textContent = `Household Tax-Free Limits: ${this.taxPlan.ownerBreakdown.map(
                    (o) => `${o.ownerLabel}: ${this.formatter.formatExactUnderLakh(o.harvestedGainInr)} / ${this.formatter.formatExactUnderLakh(o.limitInr)}`
                ).join('  •  ')}`;
                ownerStrip.classList.remove('hidden');
            } else {
                ownerStrip.classList.add('hidden');
            }
        }

        const taxDatelessEl = document.getElementById('tax-dateless-warning');
        if (taxDatelessEl) {
            if (this.taxPlan.hasUndatedHoldings) {
                taxDatelessEl.textContent = this.taxPlan.allLots.length === 0
                    ? 'Purchase dates needed: your Holdings file omits buy dates, so >12-month LTCG harvest lots are paused rather than guessed. Load a Zerodha Coin Tradebook CSV/XLSX or a Detailed CAS PDF for exact FIFO tax harvesting.'
                    : 'Partial date notice: dated Tradebook/CAS lots are listed below, while unmatched earlier units are kept separate and excluded from >12-month LTCG recommendations.';
                taxDatelessEl.classList.remove('hidden');
            } else {
                taxDatelessEl.classList.add('hidden');
            }
        }

        const upcomingEl = document.getElementById('tax-upcoming-banner');
        if (upcomingEl) {
            if (this.taxPlan.upcomingLongTermLots.length > 0) {
                const nextLot = this.taxPlan.upcomingLongTermLots[0];
                upcomingEl.textContent = `Heads up: "${nextLot.fundName}" has a lot only ${nextLot.daysRemainingToLtcg} days away from crossing 12 months (+${this.formatter.formatExactUnderLakh(nextLot.currentGainInr)} gain becomes eligible for the ₹1,25,000 tax-free limit).`;
                upcomingEl.classList.remove('hidden');
            } else {
                upcomingEl.classList.add('hidden');
            }
        }

        const tbody = document.getElementById('tax-recommendations-tbody');
        if (!tbody) return;
        tbody.replaceChildren();

        if (this.taxPlan.recommendations.length === 0) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 5;
            td.className = 'py-4 px-3 text-center text-ui-xs text-slate-600';
            td.textContent = this.taxPlan.hasUndatedHoldings
                ? 'Purchase dates are needed to identify qualifying >12-month equity lots. Add a Tradebook CSV/XLSX or Detailed CAS PDF.'
                : 'No qualifying equity holdings held > 12 months with positive profit right now.';
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }

        this.taxPlan.recommendations.forEach((rec) => {
            const tr = document.createElement('tr');
            tr.className = 'border-b border-slate-100 hover:bg-emerald-50/30';

            const tdFund = document.createElement('td');
            tdFund.className = 'py-2 px-3 text-ui-xs font-bold text-slate-900';
            tdFund.textContent = rec.fundName;
            const tdNote = document.createElement('div');
            tdNote.className = 'text-micro text-slate-500 font-normal';
            const ownerTag = rec.ownerLabel && rec.ownerLabel !== 'Primary Holder' ? `${rec.ownerLabel} • ` : '';
            tdNote.textContent = `${ownerTag}Bought ${rec.purchaseDate} (${rec.holdingDays} days)${rec.nearExitLoadRisk ? ' • Check exit load' : ''}`;
            tdFund.appendChild(tdNote);

            const tdUnits = document.createElement('td');
            tdUnits.className = 'py-2 px-3 text-right text-ui-xs font-financial-mono text-slate-700';
            tdUnits.textContent = `${rec.switchUnits.toFixed(2)} units`;

            const tdSwitch = document.createElement('td');
            tdSwitch.className = 'py-2 px-3 text-right text-ui-xs font-financial-mono font-bold text-slate-900';
            tdSwitch.textContent = this.formatter.formatExactUnderLakh(rec.switchAmountInr);

            const tdGain = document.createElement('td');
            tdGain.className = 'py-2 px-3 text-right text-ui-xs font-financial-mono font-bold text-emerald-800';
            tdGain.textContent = `+${this.formatter.formatExactUnderLakh(rec.harvestedGainInr)}`;

            const tdSaved = document.createElement('td');
            tdSaved.className = 'py-2 px-3 text-right text-ui-xs font-financial-mono font-extrabold text-emerald-900';
            tdSaved.textContent = this.formatter.formatExactUnderLakh(rec.taxSavedInr);

            tr.append(tdFund, tdUnits, tdSwitch, tdGain, tdSaved);
            tbody.appendChild(tr);
        });
    }

    private renderThreeBucketPanel(): void {
        const b = this.threeBucket;
        const setTxt = (id: string, val: string) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setTxt('bucket1-title', `Bucket 1: ${this.bucket1Years}-Year Cash Cushion`);
        setTxt('bucket1-amount', this.formatter.formatDynamic(b.bucket1InitialInr));
        setTxt('bucket1-share', `${b.bucket1SharePct.toFixed(1)}% of corpus`);
        setTxt(
            'bucket1-sub',
            `${Math.round(b.monthsSafeCashCushion)} months × ${this.formatter.formatExactUnderLakh(b.initialMonthlyWithdrawalInr)}/mo kept safe in Liquid / Arbitrage funds`
        );
        setTxt('bucket2-amount', this.formatter.formatDynamic(b.bucket2InitialInr));
        setTxt('bucket2-share', `${b.bucket2SharePct.toFixed(1)}% of corpus`);
        setTxt('bucket3-amount', this.formatter.formatDynamic(b.bucket3InitialInr));
        setTxt('bucket3-share', `${b.bucket3SharePct.toFixed(1)}% of corpus`);

        const b1Bar = document.getElementById('bucket1-bar');
        const b2Bar = document.getElementById('bucket2-bar');
        const b3Bar = document.getElementById('bucket3-bar');
        if (b1Bar) b1Bar.style.width = `${b.bucket1SharePct}%`;
        if (b2Bar) b2Bar.style.width = `${b.bucket2SharePct}%`;
        if (b3Bar) b3Bar.style.width = `${Math.max(0, 100 - b.bucket1SharePct - b.bucket2SharePct)}%`;

        const comparisonSuffix = this.crashScenario !== 'none'
            ? ` | vs. 100% Unbuffered Equity End: ${this.formatter.formatDynamic(b.unbufferedEquityEndInr)} (${b.crashProtectionGainInr >= 0 ? '+' : ''}${this.formatter.formatDynamic(b.crashProtectionGainInr)} cushion difference)`
            : '';

        setTxt(
            'bucket-crash-verdict',
            b.equitySoldDuringCrashInr === 0
                ? `Crash Shield Held: Equity sold at loss during downturn = ₹0 (${b.survivedYears} yrs covered, end balance ${this.formatter.formatDynamic(b.endingPortfolioInr)}${comparisonSuffix})`
                : `Warning: Payouts dipped into Equity during crash (${this.formatter.formatDynamic(b.equitySoldDuringCrashInr)}). Lower monthly withdrawal slightly or raise Cash Cushion.${comparisonSuffix}`
        );

        const tbody = document.getElementById('bucket-schedule-tbody');
        if (!tbody) return;
        tbody.replaceChildren();

        b.schedule.forEach((row) => {
            const tr = document.createElement('tr');
            tr.className = row.equityReturnAppliedPct < 0
                ? 'border-b border-amber-200 bg-amber-50/70'
                : 'border-b border-slate-100 hover:bg-slate-50/70';

            const makeCell = (txt: string, cls: string) => {
                const td = document.createElement('td');
                td.className = cls;
                td.textContent = txt;
                return td;
            };

            tr.append(
                makeCell(`Yr ${row.year}`, 'py-2 px-3 text-ui-xs font-bold text-slate-900 whitespace-nowrap'),
                makeCell(this.formatter.formatDynamic(row.annualWithdrawalInr), 'py-2 px-3 text-right text-ui-xs font-financial-mono text-slate-800 whitespace-nowrap'),
                makeCell(this.formatter.formatDynamic(row.bucket1EndInr), 'py-2 px-3 text-right text-ui-xs font-financial-mono font-bold text-amber-900 whitespace-nowrap'),
                makeCell(this.formatter.formatDynamic(row.bucket2EndInr), 'py-2 px-3 text-right text-ui-xs font-financial-mono font-bold text-indigo-900 whitespace-nowrap'),
                makeCell(this.formatter.formatDynamic(row.bucket3EndInr), 'py-2 px-3 text-right text-ui-xs font-financial-mono font-bold text-emerald-800 whitespace-nowrap'),
                makeCell(`${row.equityReturnAppliedPct.toFixed(1)}%`, `py-2 px-3 text-right text-ui-xs font-financial-mono font-bold whitespace-nowrap ${row.equityReturnAppliedPct < 0 ? 'text-rose-700' : 'text-emerald-700'}`),
                makeCell(row.actionNote, 'py-2 px-3 text-micro text-slate-600')
            );
            tbody.appendChild(tr);
        });
    }

    private renderFdVsSwpPanel(): void {
        const res = this.fdVsSwp;
        const setTxt = (id: string, val: string) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setTxt('fd-end-corpus', this.formatter.formatDynamic(res.fdEndingCorpusInr));
        setTxt('fd-survived-yrs', `${res.fdSurvivedYears} yrs payouts covered`);
        setTxt('fd-total-tax', `Total Income Tax Paid (${res.effectiveSlabRatePct.toFixed(1)}% slab): ${this.formatter.formatDynamic(res.fdTotalTaxPaidInr)}`);

        setTxt('swp-end-corpus', this.formatter.formatDynamic(res.swpEndingCorpusInr));
        setTxt('swp-survived-yrs', `${res.swpSurvivedYears} yrs payouts covered`);
        setTxt('swp-total-tax', `Total LTCG Tax Paid (13.0% above ₹1,25,000/yr): ${this.formatter.formatDynamic(res.swpTotalTaxPaidInr)}`);

        setTxt(
            'fd-swp-verdict',
            res.wealthAdvantageInr >= 0
                ? `Equity SWP Advantage: ${this.formatter.formatExactUnderLakh(res.wealthAdvantageInr)} more ending corpus & ${this.formatter.formatExactUnderLakh(Math.max(0, res.taxSavedWithSwpInr))} lower tax vs. Bank FD at the ${res.taxSlabPct}% slab.`
                : `At these inputs, Bank FD preserves ${this.formatter.formatExactUnderLakh(Math.abs(res.wealthAdvantageInr))} more ending corpus.`
        );
    }

    private setStatusBanner(message: string, kind: 'success' | 'error' | 'info'): void {
        const el = document.getElementById('cas-parse-status');
        if (!el) return;
        el.textContent = message;
        el.classList.remove('hidden');
        if (kind === 'error') {
            el.className = 'p-3 rounded-xl bg-rose-50 border border-rose-200 text-ui-xs font-bold text-rose-800';
        } else if (kind === 'info') {
            el.className = 'p-3 rounded-xl bg-amber-50 border border-amber-200 text-ui-xs font-bold text-amber-900';
        } else {
            el.className = 'p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-ui-xs font-bold text-emerald-900';
        }
    }
}
