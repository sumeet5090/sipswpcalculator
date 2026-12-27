import type { AdvisorProfile } from './PdfExportController.ts';
import type { ThreeBucketPlanResult } from '../engines/ThreeBucketEngine.ts';
import { CurrencyFormatter } from '../CurrencyHelper.ts';
import { AnalyticsService } from '../AnalyticsLogger.ts';
import { showExportLeadPrompt } from '../helpers/ExportLeadPrompt.ts';

const ADVISOR_PROFILE_STORAGE_KEY = 'advisor_profile_v1';

/**
 * Manages shared Practice Branding (synced via localStorage['advisor_profile_v1']),
 * offline Print Checkup Brief, server Dompdf SWP Proposal, WhatsApp scenario link,
 * and Calculator Embed code inside /portfolio-checkup.
 */
export class StudioClientOutputController {
    private formatter = new CurrencyFormatter('en-IN', 'INR', '₹');
    private cachedLogoBase64: string | null = null;
    private getThreeBucketPlan: () => ThreeBucketPlanResult;

    constructor(getThreeBucketPlan: () => ThreeBucketPlanResult) {
        this.getThreeBucketPlan = getThreeBucketPlan;
    }

    init(): void {
        this.loadSavedProfile();
        this.bindProfileInputs();
        this.bindClientDeliverables();
        this.bindEmbedBuilder();
        this.syncPreviews();
    }

    public syncPreviews(): void {
        const val = (id: string, fallback: string): string => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            return (el?.value || '').trim() || fallback;
        };

        const clientName = val('studio-client-name', 'Valued Investor');
        const proposalTitle = val('studio-proposal-title', 'Portfolio, Tax & Retirement Brief');
        const advisorName = val('studio-advisor-name', 'Financial Advisor');
        const firmName = val('studio-advisor-firm', '');
        const regNo = val('studio-advisor-reg', '');

        const setTxt = (id: string, txt: string) => {
            const el = document.getElementById(id);
            if (el) el.textContent = txt;
        };

        // Tab 4 Live Preview
        setTxt('studio-preview-client', clientName);
        setTxt('studio-preview-title', proposalTitle);
        setTxt('studio-preview-advisor', advisorName);
        setTxt('studio-preview-firm', firmName);
        setTxt('studio-preview-reg', regNo);

        // Print Letterhead
        setTxt('print-client-name', clientName);
        setTxt('print-proposal-title', proposalTitle);
        setTxt('print-advisor-name', advisorName);
        setTxt('print-advisor-firm', firmName);
        setTxt('print-advisor-reg', regNo);
        setTxt('print-report-date', new Date().toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        }));

        const syncLogo = (imgId: string) => {
            const img = document.getElementById(imgId) as HTMLImageElement | null;
            if (!img) return;
            if (this.cachedLogoBase64) {
                img.src = this.cachedLogoBase64;
                img.classList.remove('hidden');
            } else {
                img.src = '';
                img.classList.add('hidden');
            }
        };
        syncLogo('studio-preview-logo');
        syncLogo('print-logo-img');
    }

    private loadSavedProfile(): void {
        try {
            const raw = localStorage.getItem(ADVISOR_PROFILE_STORAGE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw) as AdvisorProfile;
            const setInput = (id: string, val?: string) => {
                const el = document.getElementById(id) as HTMLInputElement | null;
                if (el && val) el.value = val;
            };
            setInput('studio-advisor-name', parsed.advisorName);
            setInput('studio-advisor-firm', parsed.advisorFirm);
            setInput('studio-advisor-reg', parsed.advisorRegNo);
            setInput('studio-advisor-contact', parsed.advisorContact);
            if (parsed.logoBase64) {
                this.cachedLogoBase64 = parsed.logoBase64;
            }
        } catch {
            // Safe ignore
        }
    }

    private bindProfileInputs(): void {
        [
            'studio-client-name',
            'studio-proposal-title',
            'studio-advisor-name',
            'studio-advisor-firm',
            'studio-advisor-reg',
            'studio-advisor-contact',
        ].forEach((id) => {
            document.getElementById(id)?.addEventListener('input', () => {
                this.syncPreviews();
            });
        });

        const logoInput = document.getElementById('studio-advisor-logo') as HTMLInputElement | null;
        logoInput?.addEventListener('change', () => {
            const file = logoInput.files?.[0];
            if (!file) return;
            if (file.size > 1024 * 1024) {
                this.setProfileStatus('Logo must be 1 MB or smaller.', true);
                logoInput.value = '';
                return;
            }
            const reader = new FileReader();
            reader.onload = (ev) => {
                const dataUrl = ev.target?.result;
                if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
                    this.cachedLogoBase64 = dataUrl;
                    this.syncPreviews();
                    this.setProfileStatus('Logo loaded in browser (click Save Practice Branding to reuse everywhere).', false);
                }
            };
            reader.readAsDataURL(file);
        });

        document.getElementById('studio-save-profile-btn')?.addEventListener('click', () => {
            const read = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() || '';
            const profile: AdvisorProfile = {
                advisorName: read('studio-advisor-name'),
                advisorFirm: read('studio-advisor-firm'),
                advisorRegNo: read('studio-advisor-reg'),
                advisorContact: read('studio-advisor-contact'),
                logoBase64: this.cachedLogoBase64 || undefined,
            };
            try {
                localStorage.setItem(ADVISOR_PROFILE_STORAGE_KEY, JSON.stringify(profile));
                this.syncPreviews();
                this.setProfileStatus('✓ Saved! Practice branding now syncs across all calculator PDFs on this browser.', false);
            } catch {
                this.setProfileStatus('Unable to write to browser storage.', true);
            }
        });

        document.getElementById('studio-clear-profile-btn')?.addEventListener('click', () => {
            [
                'studio-client-name',
                'studio-proposal-title',
                'studio-advisor-name',
                'studio-advisor-firm',
                'studio-advisor-reg',
                'studio-advisor-contact',
            ].forEach((id) => {
                const el = document.getElementById(id) as HTMLInputElement | null;
                if (el) el.value = '';
            });
            this.cachedLogoBase64 = null;
            if (logoInput) logoInput.value = '';
            try {
                localStorage.removeItem(ADVISOR_PROFILE_STORAGE_KEY);
            } catch {
                // Safe ignore
            }
            this.syncPreviews();
            this.setProfileStatus('Cleared saved branding from this browser.', false);
        });
    }

    private bindClientDeliverables(): void {
        document.getElementById('studio-print-pdf-btn')?.addEventListener('click', () => {
            this.syncPreviews();
            AnalyticsService.sendFunnelEvent('checkup_print_brief');
            AnalyticsService.trackGa4Event('pdf_export', {
                export_source: 'portfolio_checkup_brief',
                calculator_type: 'portfolio_checkup',
            });
            window.print();
            showExportLeadPrompt({
                exportType: 'pdf',
                calculatorType: 'portfolio_checkup',
                exportSource: 'portfolio_checkup_brief',
            });
        });

        document.getElementById('studio-dompdf-btn')?.addEventListener('click', () => {
            void this.downloadBrandedSwpProposalPdf();
        });

        document.getElementById('studio-copy-link-btn')?.addEventListener('click', () => {
            void this.copyScenarioLink();
        });
    }

    private async downloadBrandedSwpProposalPdf(): Promise<void> {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            this.setOutputStatus('Wi-Fi is currently off — use "Print / Save Checkup Brief PDF" above.', true);
            return;
        }

        const btn = document.getElementById('studio-dompdf-btn') as HTMLButtonElement | null;
        const origHtml = btn?.innerHTML || '';
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Generating Branded PDF...';
        }

        try {
            const read = (id: string, fallback: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() || fallback;
            const plan = this.getThreeBucketPlan();
            const clientName = read('studio-client-name', 'Valued Investor');
            const swpYears = (document.getElementById('bucket-years-input') as HTMLInputElement | null)?.value || '20';
            const inflationPct = (document.getElementById('bucket-inflation-input') as HTMLInputElement | null)?.value || '6';
            const swpRatePct = (document.getElementById('swp-rate-input') as HTMLInputElement | null)?.value || '10.5';

            let customDisclaimer = '';
            try {
                const savedProfile = localStorage.getItem(ADVISOR_PROFILE_STORAGE_KEY);
                if (savedProfile) {
                    const parsed = JSON.parse(savedProfile) as AdvisorProfile;
                    customDisclaimer = parsed.customDisclaimer?.trim() || '';
                }
            } catch {
                // Safe ignore
            }

            const formData = new FormData();
            formData.append('calculator_type', 'swp');
            formData.append('clientName', clientName);
            formData.append('proposalTitle', read('studio-proposal-title', 'SWP & 3-Year Cash Cushion Proposal'));
            formData.append('advisorName', read('studio-advisor-name', 'Financial Advisor'));
            formData.append('advisorFirm', read('studio-advisor-firm', ''));
            formData.append('advisorRegNo', read('studio-advisor-reg', ''));
            formData.append('advisorContact', read('studio-advisor-contact', ''));
            if (customDisclaimer) {
                formData.append('customDisclaimer', customDisclaimer);
            }
            if (this.cachedLogoBase64) {
                formData.append('advisorLogoBase64', this.cachedLogoBase64);
            }

            formData.append('corpus', String(plan.corpusInr));
            formData.append('lumpsum', String(plan.corpusInr));
            formData.append('enable_swp', '1');
            formData.append('swp_withdrawal', String(plan.initialMonthlyWithdrawalInr));
            formData.append('swp_years', swpYears);
            formData.append('swp_stepup', inflationPct);
            formData.append('swp_rate', swpRatePct);
            formData.append('sip', '0');
            formData.append('years', '0');
            formData.append('rate', swpRatePct);
            formData.append('stepup', '0');
            formData.append('inflation', inflationPct);
            formData.append('currency_symbol', '₹');
            formData.append('currency', 'INR');
            formData.append('summary_invested', this.formatter.formatDynamic(plan.corpusInr));
            formData.append('summary_interest', this.formatter.formatDynamic(Math.max(0, plan.totalWithdrawnInr + plan.endingPortfolioInr - plan.corpusInr)));
            formData.append('summary_withdrawn', this.formatter.formatDynamic(plan.totalWithdrawnInr));
            formData.append('summary_corpus', this.formatter.formatDynamic(plan.endingPortfolioInr));
            formData.append('raw_invested', String(plan.corpusInr));
            formData.append('raw_corpus', String(plan.endingPortfolioInr));

            const res = await fetch('/generate-pdf', { method: 'POST', body: formData });
            if (!res.ok) throw new Error('PDF request failed');

            const blob = await res.blob();
            const safeClient = clientName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'Plan';
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `SWP_Proposal_${safeClient}.pdf`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            AnalyticsService.sendFunnelEvent('checkup_client_pdf');
            AnalyticsService.trackGa4Event('pdf_export', {
                export_source: 'portfolio_checkup_proposal',
                calculator_type: 'portfolio_checkup',
            });
            showExportLeadPrompt({
                exportType: 'pdf',
                calculatorType: 'portfolio_checkup',
                exportSource: 'portfolio_checkup_proposal',
            });
            this.setOutputStatus('✓ Downloaded Branded SWP Proposal PDF!', false);
        } catch {
            this.setOutputStatus('Could not generate the proposal PDF right now — please use "Print / Save Checkup Brief PDF" above.', true);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = origHtml;
            }
        }
    }

    private async copyScenarioLink(): Promise<void> {
        const plan = this.getThreeBucketPlan();
        const swpYears = (document.getElementById('bucket-years-input') as HTMLInputElement | null)?.value || '20';
        const inflationPct = (document.getElementById('bucket-inflation-input') as HTMLInputElement | null)?.value || '6';
        const swpRatePct = (document.getElementById('swp-rate-input') as HTMLInputElement | null)?.value || '10.5';
        const query = new URLSearchParams({
            corpus: String(plan.corpusInr),
            swp_withdrawal: String(plan.initialMonthlyWithdrawalInr),
            swp_years: swpYears,
            swp_stepup: inflationPct,
            swp_rate: swpRatePct,
        });
        const url = `https://sipswpcalculator.com/swp-calculator?${query.toString()}`;
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(url);
                this.setOutputStatus(`✓ Copied scenario link: ${url}`, false);
                return;
            }
        } catch {
            // Safe fallback message
        }
        this.setOutputStatus(`Scenario link ready: ${url}`, false);
    }

    private bindEmbedBuilder(): void {
        const select = document.getElementById('studio-embed-select') as HTMLSelectElement | null;
        const codeBox = document.getElementById('studio-embed-code') as HTMLTextAreaElement | null;
        const copyBtn = document.getElementById('studio-copy-embed-btn');

        const refreshSnippet = () => {
            if (!select || !codeBox) return;
            const slug = select.value || 'swp-calculator';
            codeBox.value = `<iframe src="https://sipswpcalculator.com/embed/${slug}" width="100%" height="720" frameborder="0" style="border:1px solid #e2e8f0;border-radius:16px;width:100%;max-width:1000px;height:720px;overflow:hidden;" title="Interactive Calculator"></iframe>`;
        };

        select?.addEventListener('change', refreshSnippet);
        refreshSnippet();

        copyBtn?.addEventListener('click', async () => {
            if (!codeBox) return;
            codeBox.select();
            try {
                await navigator.clipboard.writeText(codeBox.value);
                AnalyticsService.sendFunnelEvent('checkup_embed_copy');
                this.setOutputStatus('✓ Embed iframe code copied to clipboard!', false);
            } catch {
                this.setOutputStatus('Select the embed code box above to copy.', false);
            }
        });
    }

    private setProfileStatus(msg: string, isError: boolean): void {
        const el = document.getElementById('studio-profile-status');
        if (!el) return;
        el.textContent = msg;
        el.classList.remove('hidden');
        el.className = isError
            ? 'p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-caption font-bold text-rose-800'
            : 'p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-caption font-bold text-emerald-900';
    }

    private setOutputStatus(msg: string, isError: boolean): void {
        const el = document.getElementById('studio-output-feedback');
        if (!el) return;
        el.textContent = msg;
        el.classList.remove('hidden');
        el.className = isError
            ? 'p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-caption font-bold text-amber-900'
            : 'p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-caption font-bold text-emerald-900';
    }
}
