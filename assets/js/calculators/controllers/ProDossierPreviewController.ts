import { DOMAdapter } from '../../adapters/DOMAdapter.ts';
import { CurrencyFormatter } from '../CurrencyHelper.ts';
import { ModalScrollLockHelper } from '../helpers/ModalScrollLockHelper.ts';
import {
    PRO_DOSSIER_SAMPLES,
    ProDossierInputParams,
    ProDossierSnapshot,
    SECTION_198_EXEMPTION_INR,
    SampleProfileKey,
    ShareChannel,
    buildAnonymizedShareText,
    computeProDossierSnapshot,
} from '../helpers/ProDossierMath.ts';
import type { InvestmentInputs, YearResult } from '../../types';

export class ProDossierPreviewController {
    private dom: DOMAdapter;
    private formatter: CurrencyFormatter;
    private getInputs: () => InvestmentInputs;
    private getLatestResults: () => YearResult[];

    private activeSample: SampleProfileKey = 'live';
    private isRegularPlan: boolean = true;
    private unrealizedGainPct: number = 35;
    private lastSnapshot: ProDossierSnapshot | null = null;
    private cleanupFocusTrap: (() => void) | null = null;

    constructor(
        dom: DOMAdapter,
        formatter: CurrencyFormatter,
        getInputs: () => InvestmentInputs,
        getLatestResults: () => YearResult[]
    ) {
        this.dom = dom;
        this.formatter = formatter;
        this.getInputs = getInputs;
        this.getLatestResults = getLatestResults;
    }

    init(): void {
        const modal = this.dom.getElement<HTMLDialogElement>('pro-dossier-preview-modal');
        if (!modal) return;

        const triggerIds = [
            'chart-pro-dossier-btn',
            'mobile-pro-dossier-btn',
            'open-pro-dossier-btn',
            'menu-pro-dossier-btn',
            'open-home-pro-dossier-btn',
        ];

        triggerIds.forEach((id) => {
            const btn = this.dom.getElement<HTMLElement>(id);
            if (!btn) return;
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const moreMenu = this.dom.getElement<HTMLDetailsElement>('chart-more-menu');
                if (moreMenu && moreMenu.hasAttribute('open')) {
                    moreMenu.removeAttribute('open');
                }
                this.openModal(btn);
            });
        });

        // Sample source pills
        document.querySelectorAll<HTMLButtonElement>('.dossier-sample-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const key = (btn.dataset.sampleProfile || 'live') as SampleProfileKey;
                this.activeSample = key;
                if (key !== 'live' && key in PRO_DOSSIER_SAMPLES) {
                    const sample = PRO_DOSSIER_SAMPLES[key];
                    this.isRegularPlan = sample.isRegularPlan;
                    this.unrealizedGainPct = sample.unrealizedGainPct;
                }
                this.syncControlStates();
                this.recalculateAndRender();
            });
        });

        // Regular vs Direct plan buttons
        const regularBtn = this.dom.getElement<HTMLButtonElement>('dossier-plan-regular');
        const directBtn = this.dom.getElement<HTMLButtonElement>('dossier-plan-direct');
        regularBtn?.addEventListener('click', () => {
            this.isRegularPlan = true;
            this.syncControlStates();
            this.recalculateAndRender();
        });
        directBtn?.addEventListener('click', () => {
            this.isRegularPlan = false;
            this.syncControlStates();
            this.recalculateAndRender();
        });

        // Profit % chips
        document.querySelectorAll<HTMLButtonElement>('.dossier-gain-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const val = parseInt(btn.dataset.gainPct || '35', 10);
                if (Number.isFinite(val)) {
                    this.unrealizedGainPct = val;
                    this.syncControlStates();
                    this.recalculateAndRender();
                }
            });
        });

        // Privacy-Safe Share buttons
        this.dom.getElement('dossier-whatsapp-share-btn')?.addEventListener('click', () => {
            void this.handleShare('whatsapp');
        });
        this.dom.getElement('dossier-copy-share-btn')?.addEventListener('click', () => {
            void this.handleShare('copy_summary');
        });

        // Seed active calculator/sample state before jumping to full /portfolio-checkup tools
        document.querySelectorAll<HTMLAnchorElement>('[data-checkup-seed-link]').forEach((link) => {
            link.addEventListener('click', () => {
                try {
                    const active = this.resolveActiveParams();
                    const inputs = this.getInputs();
                    sessionStorage.setItem('sipswp_checkup_seed_v1', JSON.stringify({
                        corpus: active.corpus,
                        monthlyWithdrawal: active.monthlyWithdrawal,
                        years: active.years,
                        inflationPct: inputs.swp_stepup ?? inputs.inflation ?? 6,
                        isRegularPlan: active.isRegularPlan,
                        unrealizedGainPct: active.unrealizedGainPct,
                    }));
                } catch {
                    // Safe ignore when sessionStorage disabled
                }
            });
        });

        modal.addEventListener('close', () => {
            if (this.cleanupFocusTrap) {
                this.cleanupFocusTrap();
                this.cleanupFocusTrap = null;
            }
        });

        this.syncControlStates();
    }

    public openModal(triggerEl?: HTMLElement | null): void {
        const modal = this.dom.getElement<HTMLDialogElement>('pro-dossier-preview-modal');
        if (!modal) return;

        this.syncControlStates();
        this.recalculateAndRender();

        ModalScrollLockHelper.lock(triggerEl);
        if (typeof modal.showModal === 'function' && !modal.open) {
            modal.showModal();
        }
        this.cleanupFocusTrap = ModalScrollLockHelper.bindFocusTrap(modal);
    }

    private resolveActiveParams(): ProDossierInputParams {
        if (this.activeSample !== 'live' && this.activeSample in PRO_DOSSIER_SAMPLES) {
            const preset = PRO_DOSSIER_SAMPLES[this.activeSample];
            return {
                ...preset,
                isRegularPlan: this.isRegularPlan,
                unrealizedGainPct: this.unrealizedGainPct,
            };
        }

        const inputs = this.getInputs();
        const results = this.getLatestResults();
        const appEl = this.dom.getElement('calculator-app') || document.querySelector<HTMLElement>('[data-js="calculator-app"]');
        const mode = appEl?.dataset?.mode || 'swp';

        let liveCorpus = 5000000;
        if (mode === 'swp') {
            liveCorpus = inputs.corpus && inputs.corpus > 0 ? inputs.corpus : (inputs.lumpsum > 0 ? inputs.lumpsum : 5000000);
        } else if (results.length > 0) {
            const sipYears = Math.max(0, inputs.years || 0);
            const targetRow = (inputs.enable_swp && sipYears > 0 && sipYears <= results.length)
                ? results[sipYears - 1]
                : results[results.length - 1];
            liveCorpus = targetRow?.combined_total || targetRow?.begin_balance || 5000000;
        }

        const monthlyWithdrawal = inputs.enable_swp && inputs.swp_withdrawal > 0
            ? inputs.swp_withdrawal
            : Math.round((liveCorpus * 0.078) / 12);

        const years = inputs.enable_swp && inputs.swp_years > 0
            ? inputs.swp_years
            : Math.max(10, inputs.years || 20);

        const annualReturnPct = inputs.enable_swp && inputs.swp_rate > 0
            ? inputs.swp_rate
            : (inputs.rate > 0 ? inputs.rate : 8);

        return {
            corpus: liveCorpus,
            monthlyWithdrawal,
            years,
            annualReturnPct,
            isRegularPlan: this.isRegularPlan,
            unrealizedGainPct: this.unrealizedGainPct,
            label: `Live: ${this.formatter.formatDynamic(liveCorpus)} • ${years}Y SWP`,
        };
    }

    private recalculateAndRender(): void {
        const params = this.resolveActiveParams();
        const snapshot = computeProDossierSnapshot(params);
        this.lastSnapshot = snapshot;

        const summaryEl = this.dom.getElement('dossier-active-summary');
        if (summaryEl) {
            summaryEl.textContent = params.label;
        }

        const feeTitleEl = this.dom.getElement('dossier-fee-drag-title');
        const feeValEl = this.dom.getElement('dossier-fee-drag-val');
        const feeSubEl = this.dom.getElement('dossier-fee-drag-sub');
        if (feeTitleEl) {
            feeTitleEl.textContent = `Extra Fund Fees (${snapshot.years} Yrs)`;
        }
        if (feeValEl && feeSubEl) {
            if (snapshot.isRegularPlan) {
                feeValEl.textContent = `-${this.formatter.formatDynamic(snapshot.horizonFeeDragInr)}`;
                feeSubEl.textContent = `Total ${snapshot.years}-year cost of ~0.85%/yr Regular fee (including lost compounding)`;
            } else {
                feeValEl.textContent = '₹0 Extra Fees';
                feeSubEl.textContent = `Direct funds avoid ~0.85%/yr Regular charges over ${snapshot.years} yrs`;
            }
        }

        const taxValEl = this.dom.getElement('dossier-tax-alpha-val');
        const taxSubEl = this.dom.getElement('dossier-tax-alpha-sub');
        if (taxValEl && taxSubEl) {
            taxValEl.textContent = `${this.formatter.format(snapshot.annualTaxSavedInr)}/yr`;
            if (snapshot.harvestableBasePerYearInr >= SECTION_198_EXEMPTION_INR) {
                taxSubEl.textContent = 'Max tax saved at 12.5% + 4% cess (13.0% total) on ₹1.25L/yr tax-free limit';
            } else {
                taxSubEl.textContent = `Saved at 12.5% + 4% cess (13.0% total) on ${this.formatter.format(snapshot.harvestableBasePerYearInr)}/yr tax-free gains (max ₹16,250/yr)`;
            }
        }

        const bufValEl = this.dom.getElement('dossier-buffer-val');
        const bufSubEl = this.dom.getElement('dossier-buffer-sub');
        if (bufValEl && bufSubEl) {
            bufValEl.textContent = `${this.formatter.formatDynamic(snapshot.bucket1CashNeededInr)}`;
            bufSubEl.textContent = `36 months of withdrawals (${snapshot.bucket1SharePct.toFixed(1)}% of corpus) kept safe for bad market years`;
        }

        const shareTextEl = this.dom.getElement('dossier-share-preview-text');
        if (shareTextEl) {
            shareTextEl.textContent = buildAnonymizedShareText(snapshot, this.buildShareLink());
        }
    }

    private async handleShare(channel: ShareChannel): Promise<void> {
        const snapshot = this.lastSnapshot ?? computeProDossierSnapshot(this.resolveActiveParams());
        const shareUrl = this.buildShareLink();
        const shareText = buildAnonymizedShareText(snapshot, shareUrl);
        const feedbackEl = this.dom.getElement('dossier-share-feedback');

        if (channel === 'whatsapp') {
            window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener');
            this.showShareFeedback(feedbackEl, '✓ Opened WhatsApp share with anonymized summary.');
            return;
        }

        try {
            if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(shareText);
                this.showShareFeedback(feedbackEl, '✓ Privacy-safe summary copied to clipboard!');
            }
        } catch {
            this.showShareFeedback(feedbackEl, 'Select the text box above to copy your anonymized summary.');
        }
    }

    private showShareFeedback(el: HTMLElement | null, msg: string): void {
        if (!el) return;
        el.textContent = msg;
        el.classList.remove('hidden');
    }

    private buildShareLink(): string {
        const canonicalBase = 'https://sipswpcalculator.com';
        if (typeof window === 'undefined') {
            return `${canonicalBase}/swp-calculator?ref=xray_share`;
        }
        const host = window.location.hostname.toLowerCase();
        const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local');
        const baseOrigin = isLocal ? canonicalBase : window.location.origin;
        return `${baseOrigin}/swp-calculator?ref=xray_share`;
    }

    private syncControlStates(): void {
        document.querySelectorAll<HTMLButtonElement>('.dossier-sample-btn').forEach((btn) => {
            const isSelected = btn.dataset.sampleProfile === this.activeSample;
            btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
            btn.classList.toggle('border-2', isSelected);
            btn.classList.toggle('border-emerald-600', isSelected);
            btn.classList.toggle('border', !isSelected);
            btn.classList.toggle('border-slate-200/90', !isSelected);
            btn.classList.toggle('bg-white', isSelected);
            btn.classList.toggle('bg-white/80', !isSelected);
        });

        const regularBtn = this.dom.getElement<HTMLButtonElement>('dossier-plan-regular');
        const directBtn = this.dom.getElement<HTMLButtonElement>('dossier-plan-direct');
        if (regularBtn && directBtn) {
            regularBtn.setAttribute('aria-pressed', this.isRegularPlan ? 'true' : 'false');
            directBtn.setAttribute('aria-pressed', !this.isRegularPlan ? 'true' : 'false');
            regularBtn.className = this.isRegularPlan
                ? 'px-2 py-1 rounded-md bg-white text-amber-900 shadow-flat cursor-pointer'
                : 'px-2 py-1 rounded-md text-slate-600 hover:text-slate-900 cursor-pointer';
            directBtn.className = !this.isRegularPlan
                ? 'px-2 py-1 rounded-md bg-white text-emerald-800 shadow-flat cursor-pointer'
                : 'px-2 py-1 rounded-md text-slate-600 hover:text-slate-900 cursor-pointer';
        }

        document.querySelectorAll<HTMLButtonElement>('.dossier-gain-btn').forEach((btn) => {
            const val = parseInt(btn.dataset.gainPct || '35', 10);
            const active = val === this.unrealizedGainPct;
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            btn.className = active
                ? 'dossier-gain-btn px-2 py-1 rounded-md bg-white text-emerald-800 shadow-flat cursor-pointer'
                : 'dossier-gain-btn px-2 py-1 rounded-md text-slate-600 hover:text-slate-900 cursor-pointer';
        });
    }
}
