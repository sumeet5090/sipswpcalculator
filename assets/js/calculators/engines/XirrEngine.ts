import type { CasTransaction } from './CheckupTypes.ts';

const MS_PER_DAY = 86400000;

export interface DatedCashflow {
    dateMs: number;
    amount: number;
}

/**
 * Pure TypeScript XIRR (Actual Yearly Growth Rate) solver using ACT/365 day count.
 * Runs Newton-Raphson first and falls back to bounded bisection so irregular cashflows never diverge.
 */
export class XirrEngine {
    public static calculate(cashflows: ReadonlyArray<{ date: string | Date; amount: number }>): number | null {
        if (cashflows.length < 2) return null;

        const normalized: DatedCashflow[] = [];
        for (const cf of cashflows) {
            if (!Number.isFinite(cf.amount) || Math.abs(cf.amount) < 1e-6) continue;
            const dateObj = cf.date instanceof Date ? cf.date : new Date(cf.date);
            const ms = dateObj.getTime();
            if (!Number.isFinite(ms)) continue;
            normalized.push({ dateMs: ms, amount: cf.amount });
        }

        if (normalized.length < 2) return null;
        normalized.sort((a, b) => a.dateMs - b.dateMs);

        const hasPositive = normalized.some((c) => c.amount > 0);
        const hasNegative = normalized.some((c) => c.amount < 0);
        if (!hasPositive || !hasNegative) return null;

        const d0 = normalized[0].dateMs;
        const dEnd = normalized[normalized.length - 1].dateMs;
        const spanDays = (dEnd - d0) / MS_PER_DAY;
        if (spanDays < 7) return null;

        const npv = (rate: number): number => {
            if (rate <= -0.999999) return Number.POSITIVE_INFINITY;
            const base = 1 + rate;
            let total = 0;
            for (const c of normalized) {
                const t = (c.dateMs - d0) / (MS_PER_DAY * 365);
                total += c.amount / Math.pow(base, t);
            }
            return total;
        };

        const dNpv = (rate: number): number => {
            const base = 1 + rate;
            let total = 0;
            for (const c of normalized) {
                const t = (c.dateMs - d0) / (MS_PER_DAY * 365);
                if (t === 0) continue;
                total -= (t * c.amount) / Math.pow(base, t + 1);
            }
            return total;
        };

        // 1. Try fast Newton-Raphson across realistic starting guesses
        for (const initialGuess of [0.12, 0.05, 0.25, -0.1]) {
            let guess = initialGuess;
            let converged = true;
            for (let i = 0; i < 40; i++) {
                const val = npv(guess);
                if (Math.abs(val) < 1e-4) {
                    if (Number.isFinite(guess) && guess > -0.99 && guess < 10) {
                        return Math.round(guess * 10000) / 100;
                    }
                }
                const slope = dNpv(guess);
                if (!Number.isFinite(slope) || Math.abs(slope) < 1e-10) {
                    converged = false;
                    break;
                }
                const next = guess - val / slope;
                if (!Number.isFinite(next) || next <= -0.999 || next > 20) {
                    converged = false;
                    break;
                }
                if (Math.abs(next - guess) < 1e-7) {
                    return Math.round(next * 10000) / 100;
                }
                guess = next;
            }
            if (converged && Math.abs(npv(guess)) < 1e-2 && guess > -0.99 && guess < 10) {
                return Math.round(guess * 10000) / 100;
            }
        }

        // 2. Bounded bisection fallback on [-0.95, 5.0]
        let low = -0.95;
        let high = 5.0;
        let fLow = npv(low);
        const fHigh = npv(high);
        if (!Number.isFinite(fLow) || !Number.isFinite(fHigh) || fLow * fHigh > 0) {
            return null;
        }

        for (let i = 0; i < 80; i++) {
            const mid = (low + high) / 2;
            const fMid = npv(mid);
            if (!Number.isFinite(fMid)) break;
            if (Math.abs(fMid) < 1e-4 || Math.abs(high - low) < 1e-7) {
                return Math.round(mid * 10000) / 100;
            }
            if ((fLow > 0 && fMid > 0) || (fLow < 0 && fMid < 0)) {
                low = mid;
                fLow = fMid;
            } else {
                high = mid;
            }
        }

        return null;
    }

    public static calculateForScheme(
        transactions: ReadonlyArray<CasTransaction>,
        closingValuationInr: number,
        asOfDate: string
    ): number | null {
        if (transactions.length === 0 || closingValuationInr <= 0) return null;
        const cashflows = transactions.map((t) => ({
            date: t.date,
            amount: t.type === 'buy' ? -Math.abs(t.amountInr) : Math.abs(t.amountInr),
        }));
        cashflows.push({
            date: asOfDate,
            amount: Math.abs(closingValuationInr),
        });
        return XirrEngine.calculate(cashflows);
    }

    public static formatPct(xirrPct: number | null): string {
        if (xirrPct === null || !Number.isFinite(xirrPct)) {
            return 'N/A';
        }
        return `${xirrPct >= 0 ? '' : ''}${xirrPct.toFixed(1)}%`;
    }
}
