import { DOMAdapter } from '../../adapters/DOMAdapter';
import { CurrencyFormatter } from '../CurrencyHelper';
import { YearResult } from '../../types';

export class DailyAccrualController {
    private dom: DOMAdapter;
    private formatter: CurrencyFormatter;

    constructor(dom: DOMAdapter, formatter: CurrencyFormatter) {
        this.dom = dom;
        this.formatter = formatter;
    }

    init(): void {
        // Initial setup if needed
    }

    updateResults(results: YearResult[]): void {
        if (!results || results.length === 0) return;

        const lastRow = results[results.length - 1];
        if (!lastRow) return;

        const rawInterest = lastRow.interest ?? 0;
        const annualInterest = Number.isFinite(rawInterest) ? Math.max(0, rawInterest) : 0;
        const dailyInterest = Math.round(annualInterest / 365);

        const amountEl = this.dom.getElement('daily-accrual-amount');
        const equivEl = this.dom.getElement('daily-lifestyle-equiv');
        const badgeEl = this.dom.getElement('daily-lifestyle-multiplier-badge');

        if (amountEl) {
            amountEl.textContent = `${this.formatter.formatDynamic(dailyInterest)} / day`;
        }

        if (equivEl) {
            equivEl.textContent = this.getLifestyleEquivalent(dailyInterest);
        }

        if (badgeEl && dailyInterest > 0) {
            badgeEl.classList.remove('hidden');
            badgeEl.classList.add('inline-flex');
        }
    }

    private getLifestyleEquivalent(dailyInterest: number): string {
        if (dailyInterest >= 10000) {
            return '₹3.00 Lakh+/mo sustained interest or gains';
        }
        if (dailyInterest >= 5000) {
            return '₹1.50 Lakh+/mo passive housing cover';
        }
        if (dailyInterest >= 2000) {
            return '₹60,000+/mo core household cashflow';
        }
        if (dailyInterest >= 800) {
            return '₹24,000+/mo monthly utility cover';
        }
        if (dailyInterest >= 250) {
            return '₹7,500+/mo steady daily gains';
        }
        if (dailyInterest > 0) {
            return 'Early compounding stage';
        }
        return 'Daily gains at end of tenure';
    }
}
