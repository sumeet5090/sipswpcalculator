import { DOMAdapter } from '../../adapters/DOMAdapter.ts';
import { CurrencyFormatter } from '../CurrencyHelper.ts';
import { ModalScrollLockHelper } from '../helpers/ModalScrollLockHelper.ts';
import {
    PRO_DOSSIER_SAMPLES,
    CapabilityKey,
    PlanAssumption,
    ProDossierInputParams,
    ProDossierSnapshot,
    SampleProfileKey,
    ShareChannel,
    buildAnonymizedShareText,
    computeProDossierSnapshot,
    detectPotentialPii,
} from '../helpers/ProDossierMath.ts';
import type { InvestmentInputs, YearResult } from '../../types';

const VOTES_STORAGE_KEY = 'sipswp_demand_votes_v1';

interface DemandBeaconPayload {
    event_type: 'modal_opened' | 'sample_selected' | 'capability_vote' | 'share_clicked' | 'feedback_submitted';
    capability_key?: CapabilityKey | 'none';
    sample_profile?: SampleProfileKey;
    share_channel?: ShareChannel | 'none';
    calc_mode: string;
    landing_path: string;
    corpus_bucket: string;
    plan_assumption: PlanAssumption;
    device_type: 'mobile' | 'desktop' | 'tablet';
    feedback_note?: string;
}

export class ProDossierPreviewController {
    private dom: DOMAdapter;
    private formatter: CurrencyFormatter;
    private getInputs: () => InvestmentInputs;
    private getLatestResults: () => YearResult[];

    private activeSample: SampleProfileKey = 'live';
    private isRegularPlan: boolean = true;
    private unrealizedGainPct: number = 35;
    private lastSnapshot: ProDossierSnapshot | null = null;
    private lastSelectedCapability: CapabilityKey | 'none' = 'none';
    private votedCapabilities: Set<string> = new Set();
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
        this.loadSavedVotes();
    }

    init(): void {
        const modal = this.dom.getElement<HTMLDialogElement>('pro-dossier-preview-modal');
        if (!modal) return;

        const triggerIds = [
            'chart-pro-dossier-btn',
            'open-pro-dossier-btn',
            'menu-pro-dossier-btn',
            'mobile-pro-dossier-btn',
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
                this.sendSignal({
                    event_type: 'sample_selected',
                    sample_profile: key,
                });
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

        // Unrealized Gain % chips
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

        // Capability Vote buttons
        document.querySelectorAll<HTMLButtonElement>('.dossier-vote-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const cap = btn.dataset.capability as CapabilityKey | undefined;
                if (!cap) return;
                this.handleCapabilityVote(cap);
            });
        });

        // Optional non-PII feedback note
        const noteInput = this.dom.getElement<HTMLTextAreaElement>('dossier-feedback-note');
        const piiWarningEl = this.dom.getElement('dossier-pii-warning');
        noteInput?.addEventListener('input', () => {
            if (!piiWarningEl) return;
            const warning = detectPotentialPii(noteInput.value);
            if (warning) {
                piiWarningEl.textContent = warning;
                piiWarningEl.classList.remove('hidden');
            } else {
                piiWarningEl.classList.add('hidden');
            }
        });

        const submitNoteBtn = this.dom.getElement<HTMLButtonElement>('dossier-submit-note-btn');
        submitNoteBtn?.addEventListener('click', () => this.handleFeedbackSubmit());

        // Privacy-Safe Share buttons
        this.dom.getElement('dossier-native-share-btn')?.addEventListener('click', () => {
            void this.handleShare('native_share');
        });
        this.dom.getElement('dossier-whatsapp-share-btn')?.addEventListener('click', () => {
            void this.handleShare('whatsapp');
        });
        this.dom.getElement('dossier-copy-share-btn')?.addEventListener('click', () => {
            void this.handleShare('copy_summary');
        });

        modal.addEventListener('close', () => {
            if (this.cleanupFocusTrap) {
                this.cleanupFocusTrap();
                this.cleanupFocusTrap = null;
            }
        });

        this.syncControlStates();
        this.syncVoteButtonStates();
    }

    public openModal(triggerEl?: HTMLElement | null): void {
        const modal = this.dom.getElement<HTMLDialogElement>('pro-dossier-preview-modal');
        if (!modal) return;

        this.syncControlStates();
        this.syncVoteButtonStates();
        this.recalculateAndRender();

        ModalScrollLockHelper.lock(triggerEl);
        if (typeof modal.showModal === 'function' && !modal.open) {
            modal.showModal();
        }
        this.cleanupFocusTrap = ModalScrollLockHelper.bindFocusTrap(modal);

        this.sendSignal({
            event_type: 'modal_opened',
            sample_profile: this.activeSample,
        });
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

        const feeValEl = this.dom.getElement('dossier-fee-drag-val');
        const feeSubEl = this.dom.getElement('dossier-fee-drag-sub');
        if (feeValEl && feeSubEl) {
            if (snapshot.isRegularPlan) {
                feeValEl.textContent = `-${this.formatter.formatDynamic(snapshot.horizonFeeDragInr)}`;
                feeSubEl.textContent = `Money lost to higher fund charges (~${this.formatter.formatDynamic(snapshot.annualFeeDragInr)}/yr over ${snapshot.years} yrs)`;
            } else {
                feeValEl.textContent = '₹0 Extra Fees';
                feeSubEl.textContent = 'Direct funds save ~0.85%/yr in higher fund charges';
            }
        }

        const taxValEl = this.dom.getElement('dossier-tax-alpha-val');
        const taxSubEl = this.dom.getElement('dossier-tax-alpha-sub');
        if (taxValEl && taxSubEl) {
            taxValEl.textContent = `+${this.formatter.formatDynamic(snapshot.horizonTaxSavedInr)}`;
            taxSubEl.textContent = `~${this.formatter.formatDynamic(snapshot.annualTaxSavedInr)}/yr indicative (12.5% + 4% cess above ₹1.25L/yr limit)`;
        }

        const bufValEl = this.dom.getElement('dossier-buffer-val');
        const bufSubEl = this.dom.getElement('dossier-buffer-sub');
        if (bufValEl && bufSubEl) {
            bufValEl.textContent = `${this.formatter.formatDynamic(snapshot.bucket1CashNeededInr)}`;
            bufSubEl.textContent = `Safe cash for bad market years (${snapshot.bucket1SharePct.toFixed(1)}% of corpus)`;
        }

        const shareTextEl = this.dom.getElement('dossier-share-preview-text');
        if (shareTextEl) {
            shareTextEl.textContent = buildAnonymizedShareText(snapshot, this.buildShareLink());
        }
    }

    private handleCapabilityVote(capability: CapabilityKey): void {
        this.lastSelectedCapability = capability;
        const alreadyVoted = this.votedCapabilities.has(capability);
        if (!alreadyVoted) {
            this.votedCapabilities.add(capability);
            this.saveVotes();
            this.sendSignal({
                event_type: 'capability_vote',
                capability_key: capability,
                sample_profile: this.activeSample,
            });
        }

        this.syncVoteButtonStates();
        const statusEl = this.dom.getElement('dossier-vote-status');
        if (statusEl) {
            statusEl.textContent = alreadyVoted
                ? '✓ Already recorded for this browser — thank you for validating!'
                : '✓ Vote recorded (100% anonymous). This helps prioritize what we build next!';
            statusEl.classList.remove('hidden');
        }
    }

    private handleFeedbackSubmit(): void {
        const noteInput = this.dom.getElement<HTMLTextAreaElement>('dossier-feedback-note');
        const piiWarningEl = this.dom.getElement('dossier-pii-warning');
        const statusEl = this.dom.getElement('dossier-vote-status');
        if (!noteInput) return;

        const raw = noteInput.value.trim();
        if (!raw) return;

        const piiIssue = detectPotentialPii(raw);
        if (piiIssue) {
            if (piiWarningEl) {
                piiWarningEl.textContent = piiIssue;
                piiWarningEl.classList.remove('hidden');
            }
            return;
        }

        this.sendSignal({
            event_type: 'feedback_submitted',
            capability_key: this.lastSelectedCapability,
            sample_profile: this.activeSample,
            feedback_note: raw.slice(0, 240),
        });

        noteInput.value = '';
        if (piiWarningEl) piiWarningEl.classList.add('hidden');
        if (statusEl) {
            statusEl.textContent = '✓ Anonymous feedback note logged. Zero personal info was transmitted.';
            statusEl.classList.remove('hidden');
        }
    }

    private async handleShare(channel: ShareChannel): Promise<void> {
        const snapshot = this.lastSnapshot ?? computeProDossierSnapshot(this.resolveActiveParams());
        const shareUrl = this.buildShareLink();
        const shareText = buildAnonymizedShareText(snapshot, shareUrl);
        const feedbackEl = this.dom.getElement('dossier-share-feedback');

        this.sendSignal({
            event_type: 'share_clicked',
            share_channel: channel,
            capability_key: this.lastSelectedCapability,
            sample_profile: this.activeSample,
        });

        if (channel === 'whatsapp') {
            window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener');
            this.showShareFeedback(feedbackEl, '✓ Opened WhatsApp share with anonymized summary.');
            return;
        }

        if (channel === 'native_share' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            try {
                await navigator.share({
                    title: 'Portfolio Fee & Yearly Tax Savings Checkup',
                    text: shareText,
                    url: shareUrl,
                });
                this.showShareFeedback(feedbackEl, '✓ Shared anonymized insight!');
                return;
            } catch {
                // Fall back to clipboard copy if user dismissed or Web Share unsupported
            }
        }

        try {
            if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(shareText);
                this.showShareFeedback(feedbackEl, '✓ Privacy-safe insight copied to clipboard!');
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

    private syncVoteButtonStates(): void {
        document.querySelectorAll<HTMLButtonElement>('.dossier-vote-btn').forEach((btn) => {
            const cap = btn.dataset.capability || '';
            const voted = this.votedCapabilities.has(cap);
            const pill = btn.querySelector<HTMLElement>('.dossier-vote-pill');
            btn.classList.toggle('border-emerald-500', voted);
            btn.classList.toggle('bg-emerald-50/60', voted);
            if (pill) {
                pill.textContent = voted ? '✓ Voted' : 'Vote';
                pill.className = voted
                    ? 'dossier-vote-pill text-micro font-extrabold px-2 py-0.5 rounded-full bg-emerald-600 text-white border border-emerald-600'
                    : 'dossier-vote-pill text-micro font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200';
            }
        });
    }

    private loadSavedVotes(): void {
        try {
            if (typeof localStorage === 'undefined') return;
            const raw = localStorage.getItem(VOTES_STORAGE_KEY);
            if (!raw) return;
            const parsed: unknown = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                parsed.forEach((v) => {
                    if (typeof v === 'string') this.votedCapabilities.add(v);
                });
            }
        } catch {
            // Safe ignore
        }
    }

    private saveVotes(): void {
        try {
            if (typeof localStorage === 'undefined') return;
            localStorage.setItem(VOTES_STORAGE_KEY, JSON.stringify(Array.from(this.votedCapabilities)));
        } catch {
            // Safe ignore
        }
    }

    private sendSignal(partial: Partial<DemandBeaconPayload> & Pick<DemandBeaconPayload, 'event_type'>): void {
        try {
            const appEl = this.dom.getElement('calculator-app') || document.querySelector<HTMLElement>('[data-js="calculator-app"]');
            const calcMode = appEl?.dataset?.mode || 'swp';
            const landingPath = typeof window !== 'undefined' ? window.location.pathname : '/';
            const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
            const deviceType: 'mobile' | 'desktop' | 'tablet' = width < 768 ? 'mobile' : (width < 1024 ? 'tablet' : 'desktop');

            const bodyPayload: DemandBeaconPayload = {
                event_type: partial.event_type,
                capability_key: partial.capability_key ?? 'none',
                sample_profile: partial.sample_profile ?? this.activeSample,
                share_channel: partial.share_channel ?? 'none',
                calc_mode: calcMode,
                landing_path: landingPath,
                corpus_bucket: this.lastSnapshot?.corpusBucket ?? 'unknown',
                plan_assumption: this.isRegularPlan ? 'regular' : 'direct',
                device_type: deviceType,
                feedback_note: partial.feedback_note,
            };

            const json = JSON.stringify(bodyPayload);
            if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
                const blob = new Blob([json], { type: 'application/json' });
                if (navigator.sendBeacon('/log_demand_signal', blob)) {
                    return;
                }
            }

            fetch('/log_demand_signal', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: json,
                keepalive: true,
            }).catch(() => {});
        } catch {
            // Never disrupt user interaction on telemetry failure
        }
    }
}
