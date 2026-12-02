/**
 * CurrencyHelper.ts
 * Manages currency formatting according to Indian standards (Lakhs/Crores)
 * and international formats, with strict negative sign placement and zero suppression.
 * Refactored as an Object-Oriented class.
 */
export class CurrencyFormatter {
    private locale: string;
    private currency: string;
    private symbol: string;

    constructor(locale: string = 'en-IN', currency: string = 'INR', symbol: string = '₹') {
        this.locale = locale;
        this.currency = currency;
        this.symbol = symbol;
    }

    /**
     * Get currency code string.
     */
    getCurrency(): string {
        return this.currency;
    }

    /**
     * Get currency symbol string.
     */
    getSymbol(): string {
        return this.symbol;
    }

    /**
     * Update active currency configuration.
     */
    setCurrency(locale: string, currency: string, symbol: string): void {
        this.locale = locale;
        this.currency = currency;
        this.symbol = symbol;
    }

    /**
     * Standard currency formatting with negative sign preceding the currency symbol.
     */
    format(value: number): string {
        const rounded = Math.round(value + Number.EPSILON) || 0;
        if (Math.abs(rounded) === 0) {
            return `${this.symbol}0`;
        }

        const isNegative = rounded < 0;
        const absVal = Math.abs(rounded);
        const formattedNumber = new Intl.NumberFormat(this.locale, {
            maximumFractionDigits: 0,
            minimumFractionDigits: 0
        }).format(absVal);

        return isNegative ? `-${this.symbol}${formattedNumber}` : `${this.symbol}${formattedNumber}`;
    }

    /**
     * Dynamic denomination formatting (e.g. ₹10 Lakh, ₹1.5 Crore, ₹50k).
     */
    formatDynamic(amount: number): string {
        const rounded = Math.round(amount + Number.EPSILON) || 0;
        if (Math.abs(rounded) === 0) {
            return `${this.symbol}0`;
        }

        const absAmount = Math.abs(rounded);
        const isNegative = rounded < 0;
        const prefix = isNegative ? `-${this.symbol}` : this.symbol;

        if (this.currency === 'INR') {
            if (absAmount >= 10000000) {
                const cr = (absAmount / 10000000).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
                return `${prefix}${cr} Crore`;
            }
            if (absAmount >= 100000) {
                const lk = (absAmount / 100000).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
                return `${prefix}${lk} Lakh`;
            }
            if (absAmount >= 1000) {
                const k = (absAmount / 1000).toFixed(1).replace(/\.0$/, '');
                return `${prefix}${k}k`;
            }
        } else {
            if (absAmount >= 1000000000) {
                return `${prefix}${(absAmount / 1000000000).toFixed(2).replace(/\.00$/, '')}B`;
            }
            if (absAmount >= 1000000) {
                return `${prefix}${(absAmount / 1000000).toFixed(2).replace(/\.00$/, '')}M`;
            }
            if (absAmount >= 1000) {
                return `${prefix}${(absAmount / 1000).toFixed(1).replace(/\.0$/, '')}k`;
            }
        }

        return isNegative
            ? `-${this.symbol}${absAmount.toLocaleString(this.locale)}`
            : `${this.symbol}${absAmount.toLocaleString(this.locale)}`;
    }

    /**
     * Ultra-compact currency notation for metric badges and summary pills (e.g. ₹1.20 Cr, ₹40.74 L).
     */
    formatCompact(amount: number): string {
        const rounded = Math.round(amount + Number.EPSILON) || 0;
        if (Math.abs(rounded) === 0) return `${this.symbol}0`;
        const abs = Math.abs(rounded);
        const prefix = rounded < 0 ? `-${this.symbol}` : this.symbol;

        if (this.currency === 'INR') {
            if (abs >= 10000000) {
                const cr = (abs / 10000000).toFixed(2);
                return `${prefix}${cr} Cr`;
            }
            if (abs >= 100000) {
                const lk = (abs / 100000).toFixed(2);
                return `${prefix}${lk} L`;
            }
            if (abs >= 1000) {
                const k = (abs / 1000).toFixed(1).replace(/\.0$/, '');
                return `${prefix}${k}k`;
            }
        } else {
            if (abs >= 1000000000) return `${prefix}${(abs / 1000000000).toFixed(2)}B`;
            if (abs >= 1000000) return `${prefix}${(abs / 1000000).toFixed(2)}M`;
            if (abs >= 1000) return `${prefix}${(abs / 1000).toFixed(1)}k`;
        }

        return `${prefix}${abs.toLocaleString(this.locale)}`;
    }

    /**
     * Indian display helper: keeps Lakh/Crore suffix for >= ₹1,00,000 while rendering
     * exact comma-separated Indian figures (e.g. ₹49,000, ₹16,250) below ₹1,00,000.
     */
    formatExactUnderLakh(amount: number): string {
        if (this.currency === 'INR' && Math.abs(Math.round(amount + Number.EPSILON) || 0) < 100000) {
            return this.format(amount);
        }
        return this.formatDynamic(amount);
    }

    /**
     * Formats Indian word translation for live input helper badges (e.g. "≈ 25 Lakhs").
     */
    formatWordBadge(amount: number): string {
        const absVal = Math.abs(Math.round(amount + Number.EPSILON) || 0);
        if (absVal < 100000) {
            return '';
        }
        if (absVal >= 10000000) {
            const cr = (absVal / 10000000).toFixed(2).replace(/\.00$/, '');
            return `≈ ${cr} Crore${parseFloat(cr) > 1 ? 's' : ''}`;
        }
        const lk = (absVal / 100000).toFixed(2).replace(/\.00$/, '');
        return `≈ ${lk} Lakh${parseFloat(lk) > 1 ? 's' : ''}`;
    }

    /**
     * Format contextual subtext for inputs (e.g., SIP amount, Lumpsum, Target Corpus, SWP).
     */
    formatSubtext(fieldId: string, value: number, context?: { sip?: number }): string {
        if (isNaN(value) || value < 0) return '';
        if (value === 0 && fieldId !== 'stepup') return '';

        if (fieldId === 'sip') {
            const annual = value * 12;
            const daily = Math.round(value / 30);
            const annualFormatted = this.formatDynamic(annual);
            const monthlyFormatted = this.formatDynamic(value);
            return `${monthlyFormatted}/mo • ₹${daily.toLocaleString('en-IN')}/day • ${annualFormatted}/yr`;
        }

        if (fieldId === 'swp' || fieldId === 'swp_withdrawal' || fieldId === 'swp_amount') {
            const annual = value * 12;
            const daily = Math.round(value / 30);
            const annualFormatted = this.formatDynamic(annual);
            const monthlyFormatted = this.formatDynamic(value);
            return `${monthlyFormatted}/mo • ₹${daily.toLocaleString('en-IN')}/day payout • ${annualFormatted}/yr`;
        }

        if (fieldId === 'lumpsum' || fieldId === 'corpus' || fieldId === 'initial_corpus' || fieldId === 'target_corpus') {
            return this.formatDynamic(value);
        }

        if (fieldId.endsWith('_principal') || fieldId.endsWith('_deposit') || fieldId.endsWith('_amount') || fieldId.endsWith('_initial') || fieldId.endsWith('_final')) {
            return this.formatDynamic(value);
        }

        if (fieldId === 'years' || fieldId === 'swp_years' || fieldId.endsWith('_years')) {
            const months = value * 12;
            return `${value} Year${value > 1 ? 's' : ''} (${months} Months)`;
        }

        if (fieldId.endsWith('_rate')) {
            return `${value.toFixed(1).replace(/\.0$/, '')}% p.a.`;
        }

        if (fieldId === 'rate') {
            let assetContext = '';
            if (value > 15) {
                assetContext = ' • ⚠️ Exceeds Nifty 50 15Y Baseline (12-13.5%)';
            } else if (value >= 13.5) {
                assetContext = ' • Aggressive Mid/Small Cap Equity';
            } else if (value >= 11) {
                assetContext = ' • Nifty 50 15Y Benchmark (12.0–13.5% CAGR)';
            } else if (value >= 8) {
                assetContext = ' • Balanced Hybrid Allocation';
            } else {
                assetContext = ' • Conservative Debt / FD';
            }
            return `${value.toFixed(1).replace(/\.0$/, '')}% p.a.${assetContext}`;
        }

        if (fieldId === 'swp_rate') {
            let assetContext = '';
            if (value >= 10) assetContext = ' • Hybrid Equity';
            else if (value >= 7) assetContext = ' • Conservative Debt/Arbitrage';
            else assetContext = ' • Capital Preservation';
            return `${value.toFixed(1).replace(/\.0$/, '')}% p.a.${assetContext}`;
        }

        if (fieldId === 'stepup') {
            if (value <= 0) {
                return '0% • Constant SIP without annual step-up';
            }
            if (context?.sip && context.sip > 0) {
                const delta = Math.round(context.sip * (value / 100));
                const nextYearSip = context.sip + delta;
                return `${value.toFixed(1).replace(/\.0$/, '')}% p.a. (+${this.formatDynamic(delta)}/mo in Yr 2 • ${this.formatDynamic(nextYearSip)}/mo)`;
            }
            return `${value.toFixed(1).replace(/\.0$/, '')}% annual top-up with salary hike`;
        }

        if (fieldId === 'inflation') {
            return `${value.toFixed(1).replace(/\.0$/, '')}% p.a. purchasing power discount`;
        }

        return '';
    }

    /**
     * Format screen-reader accessible verbalization of field value.
     */
    formatAriaAnnouncement(fieldId: string, value: number): string {
        if (isNaN(value)) return '0';
        if (fieldId === 'sip') {
            return `${this.formatDynamic(value)} per month investment`;
        }
        if (fieldId === 'swp_withdrawal' || fieldId === 'swp') {
            return `${this.formatDynamic(value)} per month systematic withdrawal`;
        }
        if (fieldId === 'lumpsum' || fieldId === 'corpus' || fieldId === 'target_corpus' || fieldId.endsWith('_principal') || fieldId.endsWith('_deposit') || fieldId.endsWith('_amount') || fieldId.endsWith('_initial') || fieldId.endsWith('_final')) {
            return `${this.formatDynamic(value)} principal`;
        }
        if (fieldId === 'years' || fieldId === 'swp_years' || fieldId.endsWith('_years')) {
            return `${value} Year${value === 1 ? '' : 's'} duration`;
        }
        if (fieldId === 'rate' || fieldId === 'swp_rate' || fieldId.endsWith('_rate')) {
            return `${value} Percent expected return`;
        }
        if (fieldId === 'stepup' || fieldId === 'swp_stepup') {
            return `${value} Percent annual step up`;
        }
        if (fieldId === 'inflation') {
            return `${value} Percent expected inflation`;
        }
        return `${value}`;
    }
}

