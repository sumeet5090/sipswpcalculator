export type SampleProfileKey = 'live' | 'pre_retiree_regular' | 'ltcg_harvester' | 'nri_rnor_swp';
export type ShareChannel = 'whatsapp' | 'copy_summary';
export type CorpusBucket = 'under_25l' | '25l_75l' | '75l_2cr' | 'above_2cr' | 'unknown';

export interface ProDossierInputParams {
    corpus: number;
    monthlyWithdrawal: number;
    years: number;
    annualReturnPct: number;
    isRegularPlan: boolean;
    unrealizedGainPct: number;
    label: string;
}

export interface ProDossierSnapshot {
    corpus: number;
    monthlyWithdrawal: number;
    years: number;
    annualReturnPct: number;
    isRegularPlan: boolean;
    unrealizedGainPct: number;
    annualFeeDragInr: number;
    horizonFeeDragInr: number;
    harvestableBasePerYearInr: number;
    annualTaxSavedInr: number;
    horizonTaxSavedInr: number;
    bucket1CashNeededInr: number;
    bucket1SharePct: number;
    corpusBucket: CorpusBucket;
}

export const PRO_DOSSIER_SAMPLES: Record<Exclude<SampleProfileKey, 'live'>, ProDossierInputParams> = {
    pre_retiree_regular: {
        corpus: 7500000,
        monthlyWithdrawal: 48750,
        years: 20,
        annualReturnPct: 8.0,
        isRegularPlan: true,
        unrealizedGainPct: 35,
        label: 'Sample: ₹75L Pre-Retiree (Regular MF)',
    },
    ltcg_harvester: {
        corpus: 5000000,
        monthlyWithdrawal: 32500,
        years: 20,
        annualReturnPct: 10.0,
        isRegularPlan: false,
        unrealizedGainPct: 55,
        label: 'Sample: ₹50L Profit Plan',
    },
    nri_rnor_swp: {
        corpus: 20000000,
        monthlyWithdrawal: 130000,
        years: 25,
        annualReturnPct: 8.5,
        isRegularPlan: true,
        unrealizedGainPct: 35,
        label: 'Sample: ₹2 Cr NRI Return-to-India SWP',
    },
};

const REGULAR_VS_DIRECT_DRAG_PCT = 0.85;
export const SECTION_198_EXEMPTION_INR = 125000;
const EFFECTIVE_LTCG_RATE = 0.13; // 12.5% base + 4% Health & Education Cess

function simulateSwpTotalValue(
    startingCorpus: number,
    monthlyWithdrawal: number,
    years: number,
    annualRatePct: number
): number {
    const months = Math.max(1, Math.min(40, Math.trunc(years))) * 12;
    const monthlyRate = (Math.max(0, annualRatePct) / 100) / 12;
    let balance = Math.max(0, startingCorpus);
    let totalWithdrawn = 0;

    for (let m = 0; m < months; m++) {
        if (balance <= 0) break;
        const actualWithdrawal = Math.min(balance, Math.max(0, monthlyWithdrawal));
        totalWithdrawn += actualWithdrawal;
        balance = Math.max(0, (balance - actualWithdrawal) * (1 + monthlyRate));
    }

    return balance + totalWithdrawn;
}

export function getCorpusBucket(corpus: number): CorpusBucket {
    if (!Number.isFinite(corpus) || corpus <= 0) return 'unknown';
    if (corpus < 2500000) return 'under_25l';
    if (corpus < 7500000) return '25l_75l';
    if (corpus <= 20000000) return '75l_2cr';
    return 'above_2cr';
}

export function computeProDossierSnapshot(params: ProDossierInputParams): ProDossierSnapshot {
    const corpus = Math.max(100000, params.corpus || 5000000);
    const monthlyWithdrawal = Math.max(0, params.monthlyWithdrawal || 0);
    const years = Math.max(1, Math.min(35, Math.trunc(params.years || 20)));
    const annualReturnPct = Math.max(4, Math.min(20, params.annualReturnPct || 8));
    const unrealizedGainPct = Math.max(5, Math.min(80, params.unrealizedGainPct || 35));

    // 1. Regular vs. Direct Fee Gap (~0.85%/yr + lost compounding over horizon)
    const annualFeeDragInr = params.isRegularPlan
        ? Math.round(corpus * (REGULAR_VS_DIRECT_DRAG_PCT / 100))
        : 0;

    let horizonFeeDragInr = 0;
    if (params.isRegularPlan) {
        const directTotal = simulateSwpTotalValue(corpus, monthlyWithdrawal, years, annualReturnPct);
        const regularTotal = simulateSwpTotalValue(
            corpus,
            monthlyWithdrawal,
            years,
            Math.max(0.5, annualReturnPct - REGULAR_VS_DIRECT_DRAG_PCT)
        );
        horizonFeeDragInr = Math.max(0, Math.round(directTotal - regularTotal));
    }

    // 2. Section 198 (formerly 112A) Annual Exemption Headroom (₹1.25L/yr @ 12.5% + 4% cess = ₹16,250/yr max)
    const gainShare = unrealizedGainPct / 100;
    const annualRealizedBase = monthlyWithdrawal > 0
        ? monthlyWithdrawal * 12 * gainShare
        : corpus * 0.08;
    const harvestableBasePerYearInr = Math.min(
        SECTION_198_EXEMPTION_INR,
        Math.max(annualRealizedBase, Math.min(corpus * gainShare, SECTION_198_EXEMPTION_INR))
    );
    const annualTaxSavedInr = Math.round(harvestableBasePerYearInr * EFFECTIVE_LTCG_RATE);
    const horizonTaxSavedInr = Math.round(annualTaxSavedInr * years);

    // 3. 36-Month Cash Cushion (Safe Liquid/Arbitrage Reserve)
    const bucket1CashNeededInr = Math.round(monthlyWithdrawal * 36);
    const bucket1SharePct = corpus > 0
        ? Math.min(100, Math.round((bucket1CashNeededInr / corpus) * 1000) / 10)
        : 0;

    return {
        corpus,
        monthlyWithdrawal,
        years,
        annualReturnPct,
        isRegularPlan: params.isRegularPlan,
        unrealizedGainPct,
        annualFeeDragInr,
        horizonFeeDragInr,
        harvestableBasePerYearInr,
        annualTaxSavedInr,
        horizonTaxSavedInr,
        bucket1CashNeededInr,
        bucket1SharePct,
        corpusBucket: getCorpusBucket(corpus),
    };
}

export function buildAnonymizedShareText(snapshot: ProDossierSnapshot, shareUrl: string): string {
    const feeLine = snapshot.isRegularPlan
        ? `switching from Regular to Direct funds avoids ~0.85%/yr in extra fund fees`
        : `keeping lower-fee Direct funds avoids ~0.85%/yr in extra fund fees`;

    const formattedAnnualTax = `₹${snapshot.annualTaxSavedInr.toLocaleString('en-IN')}`;
    const taxLine = snapshot.harvestableBasePerYearInr >= SECTION_198_EXEMPTION_INR
        ? `using the ₹1.25 Lakh/yr tax-free profit limit saves up to ${formattedAnnualTax}/yr in tax`
        : `using the ₹1.25 Lakh/yr tax-free profit limit saves ~${formattedAnnualTax}/yr in tax`;

    return `Checked my ${snapshot.years}-yr retirement withdrawal plan on sipswpcalculator.com: ${feeLine}, ${taxLine}, and a 3-year cash cushion sets aside ${snapshot.bucket1SharePct.toFixed(1)}% of my corpus in safe cash for bad market years. Check yours without uploading files: ${shareUrl}`;
}
