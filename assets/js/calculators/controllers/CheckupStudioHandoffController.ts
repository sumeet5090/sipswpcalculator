import { DOMAdapter } from '../../adapters/DOMAdapter.ts';
import type { InvestmentInputs, YearResult } from '../../types';

const CHECKUP_SEED_STORAGE_KEY = 'sipswp_checkup_seed_v1';

/**
 * Direct handoff controller linking calculator result toolbars straight to /portfolio-checkup
 * with live slider/simulation values seeded in sessionStorage (zero intermediate modal).
 */
export class CheckupStudioHandoffController {
    private dom: DOMAdapter;
    private getInputs: () => InvestmentInputs;
    private getLatestResults: () => YearResult[];

    constructor(
        dom: DOMAdapter,
        getInputs: () => InvestmentInputs,
        getLatestResults: () => YearResult[]
    ) {
        this.dom = dom;
        this.getInputs = getInputs;
        this.getLatestResults = getLatestResults;
    }

    init(): void {
        const triggerIds = ['chart-pro-dossier-btn', 'mobile-pro-dossier-btn'];
        const triggers = new Set<HTMLElement>();
        triggerIds.forEach((id) => {
            const btn = this.dom.getElement<HTMLElement>(id);
            if (btn) triggers.add(btn);
        });
        document.querySelectorAll<HTMLElement>('[data-checkup-handoff="true"]').forEach((el) => {
            triggers.add(el);
        });

        triggers.forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const targetUrl = this.persistSeed();
                window.location.assign(targetUrl);
            });
        });
    }

    private persistSeed(): string {
        const appEl = this.dom.getElement('calculator-app')
            || document.querySelector<HTMLElement>('[data-js="calculator-app"]');
        const mode = appEl?.dataset?.mode || 'swp';
        try {
            const inputs = this.getInputs();
            const results = this.getLatestResults();

            let liveCorpus = 5000000;
            if (mode === 'swp') {
                liveCorpus = inputs.corpus && inputs.corpus > 0
                    ? inputs.corpus
                    : (inputs.lumpsum > 0 ? inputs.lumpsum : 5000000);
            } else if (results.length > 0) {
                const sipYears = Math.max(0, inputs.years || 0);
                const targetRow = (inputs.enable_swp && sipYears > 0 && sipYears <= results.length)
                    ? results[sipYears - 1]
                    : results[results.length - 1];
                liveCorpus = targetRow?.combined_total || targetRow?.begin_balance || 5000000;
            }

            const monthlyWithdrawal = inputs.enable_swp && inputs.swp_withdrawal > 0
                ? inputs.swp_withdrawal
                : Math.round((liveCorpus * 0.065) / 12);

            const years = inputs.enable_swp && inputs.swp_years > 0
                ? inputs.swp_years
                : Math.max(10, inputs.years || 20);

            sessionStorage.setItem(CHECKUP_SEED_STORAGE_KEY, JSON.stringify({
                corpus: liveCorpus,
                monthlyWithdrawal,
                years,
                inflationPct: inputs.swp_stepup ?? inputs.inflation ?? 6,
                isRegularPlan: true,
                unrealizedGainPct: 35,
            }));
        } catch {
            // Safe ignore when sessionStorage disabled
        }
        if (mode === 'tax_harvest') return '/portfolio-checkup#tax';
        if (mode === 'fd' || mode === 'post_retirement') return '/portfolio-checkup#buckets';
        return '/portfolio-checkup';
    }
}
