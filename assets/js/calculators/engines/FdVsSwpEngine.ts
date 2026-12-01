export interface FdVsSwpInput {
    corpusInr: number;
    monthlyWithdrawalInr: number;
    years: number;
    inflationPct: number;
    fdRatePct?: number;
    swpRatePct?: number;
    taxSlabPct?: number; // 0, 10, 20, or 30
}

export interface FdVsSwpRow {
    year: number;
    annualWithdrawalInr: number;
    fdEndInr: number;
    fdAnnualTaxInr: number;
    swpEndInr: number;
    swpAnnualTaxInr: number;
}

export interface FdVsSwpResult {
    corpusInr: number;
    initialMonthlyWithdrawalInr: number;
    taxSlabPct: number;
    effectiveSlabRatePct: number;
    fdRatePct: number;
    swpRatePct: number;
    fdSurvivedYears: number;
    swpSurvivedYears: number;
    fdTotalTaxPaidInr: number;
    swpTotalTaxPaidInr: number;
    taxSavedWithSwpInr: number;
    fdEndingCorpusInr: number;
    swpEndingCorpusInr: number;
    wealthAdvantageInr: number;
    schedule: FdVsSwpRow[];
}

/**
 * Pure Bank FD vs. Equity Mutual Fund SWP Post-Tax Comparison Engine.
 * Bank FD interest is taxed annually at slab rate (+4% cess).
 * Equity SWP taxes only the proportional gain portion above ₹1,25,000/yr at 12.5% (+4% cess = 13.0%)
 * under Section 198 of the Income-tax Act, 2025 (formerly Section 112A).
 */
export class FdVsSwpEngine {
    private static readonly LTCG_EXEMPTION_INR = 125000;
    private static readonly LTCG_EFFECTIVE_RATE = 0.13; // 12.5% + 4% cess

    public static compare(input: FdVsSwpInput): FdVsSwpResult {
        const corpus = Math.max(100000, input.corpusInr || 7500000);
        const monthlyBase = Math.max(1000, input.monthlyWithdrawalInr || 45000);
        const years = Math.max(5, Math.min(35, Math.trunc(input.years || 20)));
        const inflation = Math.max(0, Math.min(12, input.inflationPct ?? 6)) / 100;
        const fdRatePct = Math.max(3, Math.min(10, input.fdRatePct ?? 7.0));
        const swpRatePct = Math.max(5, Math.min(16, input.swpRatePct ?? 10.5));
        const taxSlabPct = Math.max(0, Math.min(30, input.taxSlabPct ?? 30));

        const fdRate = fdRatePct / 100;
        const swpRate = swpRatePct / 100;
        const effectiveSlabRate = (taxSlabPct / 100) * 1.04; // includes 4% cess

        let fdBalance = corpus;
        let swpBalance = corpus;
        let swpCostBasis = corpus;

        let fdSurvivedYears = 0;
        let swpSurvivedYears = 0;
        let fdTotalTaxPaidInr = 0;
        let swpTotalTaxPaidInr = 0;
        const schedule: FdVsSwpRow[] = [];

        for (let y = 1; y <= years; y++) {
            const annualNeed = monthlyBase * 12 * Math.pow(1 + inflation, y - 1);

            // 1. Bank FD Year Simulation
            const fdInterest = fdBalance * fdRate;
            const fdTax = Math.round(fdInterest * effectiveSlabRate);
            fdTotalTaxPaidInr += fdTax;
            const fdAfterGrowthAndTax = Math.max(0, fdBalance + fdInterest - fdTax);
            const fdPaid = Math.min(fdAfterGrowthAndTax, annualNeed);
            if (fdPaid >= annualNeed * 0.999) fdSurvivedYears++;
            fdBalance = Math.max(0, fdAfterGrowthAndTax - fdPaid);

            // 2. Equity SWP Year Simulation (proportional gain basis)
            let swpTax = 0;
            if (swpBalance > 0) {
                const swpAfterGrowth = swpBalance * (1 + swpRate);
                const swpPaid = Math.min(swpAfterGrowth, annualNeed);
                if (swpPaid >= annualNeed * 0.999) swpSurvivedYears++;

                const gainRatio = swpAfterGrowth > swpCostBasis
                    ? (swpAfterGrowth - swpCostBasis) / swpAfterGrowth
                    : 0;
                const realizedGain = swpPaid * gainRatio;
                const taxableGain = Math.max(0, realizedGain - FdVsSwpEngine.LTCG_EXEMPTION_INR);
                swpTax = Math.round(taxableGain * FdVsSwpEngine.LTCG_EFFECTIVE_RATE);
                swpTotalTaxPaidInr += swpTax;

                const principalWithdrawn = swpPaid * (1 - gainRatio);
                swpCostBasis = Math.max(0, swpCostBasis - principalWithdrawn);
                swpBalance = Math.max(0, swpAfterGrowth - swpPaid - swpTax);
            }

            schedule.push({
                year: y,
                annualWithdrawalInr: Math.round(annualNeed),
                fdEndInr: Math.round(fdBalance),
                fdAnnualTaxInr: fdTax,
                swpEndInr: Math.round(swpBalance),
                swpAnnualTaxInr: swpTax,
            });
        }

        const fdEndingCorpusInr = Math.round(fdBalance);
        const swpEndingCorpusInr = Math.round(swpBalance);

        return {
            corpusInr: Math.round(corpus),
            initialMonthlyWithdrawalInr: Math.round(monthlyBase),
            taxSlabPct,
            effectiveSlabRatePct: Math.round(effectiveSlabRate * 1000) / 10,
            fdRatePct,
            swpRatePct,
            fdSurvivedYears,
            swpSurvivedYears,
            fdTotalTaxPaidInr: Math.round(fdTotalTaxPaidInr),
            swpTotalTaxPaidInr: Math.round(swpTotalTaxPaidInr),
            taxSavedWithSwpInr: Math.round(fdTotalTaxPaidInr - swpTotalTaxPaidInr),
            fdEndingCorpusInr,
            swpEndingCorpusInr,
            wealthAdvantageInr: swpEndingCorpusInr - fdEndingCorpusInr,
            schedule,
        };
    }
}
