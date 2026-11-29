export type CrashScenario = 'none' | 'year1_crash' | 'year3_crash';

export interface ThreeBucketInput {
    corpusInr: number;
    monthlyWithdrawalInr: number;
    years: number;
    inflationPct: number;
    bucket1Years?: number;
    bucket2Years?: number;
    bucket1ReturnPct?: number;
    bucket2ReturnPct?: number;
    bucket3ReturnPct?: number;
    crashScenario?: CrashScenario;
}

export interface ThreeBucketScheduleRow {
    year: number;
    annualWithdrawalInr: number;
    bucket1EndInr: number;
    bucket2EndInr: number;
    bucket3EndInr: number;
    totalPortfolioEndInr: number;
    equityReturnAppliedPct: number;
    actionNote: string;
}

export interface ThreeBucketPlanResult {
    corpusInr: number;
    initialMonthlyWithdrawalInr: number;
    bucket1InitialInr: number;
    bucket2InitialInr: number;
    bucket3InitialInr: number;
    bucket1SharePct: number;
    bucket2SharePct: number;
    bucket3SharePct: number;
    monthsSafeCashCushion: number;
    survivedYears: number;
    totalWithdrawnInr: number;
    endingPortfolioInr: number;
    unbufferedEquityEndInr: number;
    crashProtectionGainInr: number;
    equitySoldDuringCrashInr: number;
    depletedAtYear: number | null;
    schedule: ThreeBucketScheduleRow[];
}

/**
 * Pure 3-Year Market Crash Safety Plan (3-Bucket Drawdown Engine).
 * Bucket 1: 3-Year Safe Cash Cushion (Liquid / Arbitrage) so equity is never sold in crash years.
 * Bucket 2: Years 4-7 Stability Bridge (Hybrid / Short-Duration Debt) to refill Bucket 1.
 * Bucket 3: Year 8+ Equity Growth Engine compounding untouched during downturns.
 */
export class ThreeBucketEngine {
    public static simulate(input: ThreeBucketInput): ThreeBucketPlanResult {
        const corpus = Math.max(100000, input.corpusInr || 5000000);
        const monthlyBase = Math.max(1000, input.monthlyWithdrawalInr || 35000);
        const years = Math.max(5, Math.min(40, Math.trunc(input.years || 20)));
        const inflation = Math.max(0, Math.min(12, input.inflationPct ?? 6)) / 100;

        const b1Years = Math.max(1, Math.min(5, Math.trunc(input.bucket1Years ?? 3)));
        const b2Years = Math.max(1, Math.min(6, Math.trunc(input.bucket2Years ?? 4)));
        const b1Rate = Math.max(2, Math.min(10, input.bucket1ReturnPct ?? 6.5)) / 100;
        const b2Rate = Math.max(3, Math.min(12, input.bucket2ReturnPct ?? 7.5)) / 100;
        const b3BaseRate = Math.max(5, Math.min(18, input.bucket3ReturnPct ?? 11.0)) / 100;
        const crash = input.crashScenario ?? 'year1_crash';

        // Target sizes using PV of future inflation-adjusted withdrawals
        const annualWithdrawals: number[] = [];
        for (let y = 1; y <= years; y++) {
            annualWithdrawals.push(monthlyBase * 12 * Math.pow(1 + inflation, y - 1));
        }

        let targetB1 = 0;
        for (let i = 0; i < Math.min(b1Years, years); i++) {
            targetB1 += annualWithdrawals[i] / Math.pow(1 + b1Rate, i);
        }

        let targetB2 = 0;
        for (let i = b1Years; i < Math.min(b1Years + b2Years, years); i++) {
            targetB2 += annualWithdrawals[i] / Math.pow(1 + b2Rate, i - b1Years);
        }

        let bucket1 = Math.min(corpus, Math.round(targetB1));
        let bucket2 = Math.min(Math.max(0, corpus - bucket1), Math.round(targetB2));
        let bucket3 = Math.max(0, Math.round(corpus - bucket1 - bucket2));

        const initialB1 = bucket1;
        const initialB2 = bucket2;
        const initialB3 = bucket3;

        const schedule: ThreeBucketScheduleRow[] = [];
        let totalWithdrawnInr = 0;
        let survivedYears = 0;
        let depletedAtYear: number | null = null;
        let equitySoldDuringCrashInr = 0;
        let unbufferedEquity = corpus;

        for (let y = 1; y <= years; y++) {
            const need = annualWithdrawals[y - 1];
            const futureWindowStart = y;
            let desiredB1Target = 0;
            for (let k = futureWindowStart; k < Math.min(futureWindowStart + b1Years, years); k++) {
                desiredB1Target += annualWithdrawals[k] / Math.pow(1 + b1Rate, k - futureWindowStart);
            }

            let desiredB2Target = 0;
            for (let k = futureWindowStart + b1Years; k < Math.min(futureWindowStart + b1Years + b2Years, years); k++) {
                desiredB2Target += annualWithdrawals[k] / Math.pow(1 + b2Rate, k - (futureWindowStart + b1Years));
            }

            // Crash return profile: severe -35% equity shock + gentle +18% recovery next year
            let equityReturn = b3BaseRate;
            let isCrashYear = false;
            if (crash === 'year1_crash') {
                if (y === 1) {
                    equityReturn = -0.35;
                    isCrashYear = true;
                } else if (y === 2) {
                    equityReturn = 0.18;
                }
            } else if (crash === 'year3_crash') {
                if (y === 3) {
                    equityReturn = -0.35;
                    isCrashYear = true;
                } else if (y === 4) {
                    equityReturn = 0.18;
                }
            }

            // Counterfactual: 100% unbuffered equity selling shares directly through the crash
            unbufferedEquity = Math.max(0, (unbufferedEquity - need) * (1 + equityReturn));

            // 1. Draw living cash primarily from Bucket 1 (Safe Cash Cushion)
            let paid = 0;
            if (bucket1 >= need) {
                bucket1 -= need;
                paid = need;
            } else {
                paid = bucket1;
                bucket1 = 0;
                let shortfall = need - paid;
                if (bucket2 >= shortfall) {
                    bucket2 -= shortfall;
                    paid += shortfall;
                } else {
                    paid += bucket2;
                    shortfall -= bucket2;
                    bucket2 = 0;
                    const takeFromB3 = Math.min(bucket3, shortfall);
                    bucket3 -= takeFromB3;
                    paid += takeFromB3;
                    if (isCrashYear && takeFromB3 > 0) {
                        equitySoldDuringCrashInr += takeFromB3;
                    }
                }
            }

            totalWithdrawnInr += paid;
            if (paid >= need * 0.999) {
                survivedYears++;
            } else if (depletedAtYear === null) {
                depletedAtYear = y;
            }

            // 2. Compound remaining balances
            bucket1 = bucket1 * (1 + b1Rate);
            bucket2 = bucket2 * (1 + b2Rate);
            bucket3 = Math.max(0, bucket3 * (1 + equityReturn));

            // 3. Refill rules (strictly never sell equity Bucket 3 during crash year or when negative!)
            let actionNote = 'Drawing safely from 3-Yr Cash Cushion';
            if (isCrashYear) {
                actionNote = 'Market -35% drop: Equity untouched; cash cushion covers payouts';
            } else if (bucket1 < desiredB1Target && bucket2 > 0) {
                const topup1 = Math.min(bucket2, desiredB1Target - bucket1);
                bucket1 += topup1;
                bucket2 -= topup1;
                if (equityReturn > 0 && bucket2 < desiredB2Target && bucket3 > 0) {
                    const topup2 = Math.min(bucket3, desiredB2Target - bucket2);
                    bucket2 += topup2;
                    bucket3 -= topup2;
                    actionNote = 'Refilled Cash & Stability Bridge from Equity gains';
                } else {
                    actionNote = 'Refilled Cash Cushion from Stability Bridge';
                }
            } else if (equityReturn > 0 && bucket2 < desiredB2Target && bucket3 > 0) {
                const topup2 = Math.min(bucket3, desiredB2Target - bucket2);
                bucket2 += topup2;
                bucket3 -= topup2;
                actionNote = 'Refilled Stability Bridge from Equity growth';
            }

            if (paid < need * 0.999 && bucket1 + bucket2 + bucket3 <= 1) {
                actionNote = 'Portfolio depleted before target tenure';
            }

            const totalEnd = bucket1 + bucket2 + bucket3;
            schedule.push({
                year: y,
                annualWithdrawalInr: Math.round(paid),
                bucket1EndInr: Math.round(bucket1),
                bucket2EndInr: Math.round(bucket2),
                bucket3EndInr: Math.round(bucket3),
                totalPortfolioEndInr: Math.round(totalEnd),
                equityReturnAppliedPct: Math.round(equityReturn * 1000) / 10,
                actionNote,
            });
        }

        const monthsSafeCashCushion = monthlyBase > 0
            ? Math.min(60, Math.round((initialB1 / monthlyBase) * 10) / 10)
            : b1Years * 12;

        const endingPortfolioInr = Math.round(bucket1 + bucket2 + bucket3);
        const unbufferedEquityEndInr = Math.round(unbufferedEquity);

        return {
            corpusInr: Math.round(corpus),
            initialMonthlyWithdrawalInr: Math.round(monthlyBase),
            bucket1InitialInr: initialB1,
            bucket2InitialInr: initialB2,
            bucket3InitialInr: initialB3,
            bucket1SharePct: Math.round((initialB1 / corpus) * 1000) / 10,
            bucket2SharePct: Math.round((initialB2 / corpus) * 1000) / 10,
            bucket3SharePct: Math.round((initialB3 / corpus) * 1000) / 10,
            monthsSafeCashCushion,
            survivedYears,
            totalWithdrawnInr: Math.round(totalWithdrawnInr),
            endingPortfolioInr,
            unbufferedEquityEndInr,
            crashProtectionGainInr: endingPortfolioInr - unbufferedEquityEndInr,
            equitySoldDuringCrashInr: Math.round(equitySoldDuringCrashInr),
            depletedAtYear,
            schedule,
        };
    }
}
