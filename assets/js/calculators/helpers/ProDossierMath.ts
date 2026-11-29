export type SampleProfileKey = 'live' | 'pre_retiree_regular' | 'ltcg_harvester' | 'nri_rnor_swp';
export type CapabilityKey = 'cas_xray' | 'itr_harvest_excel' | 'swp_3bucket_dossier' | 'fee_only_ria';
export type ShareChannel = 'native_share' | 'whatsapp' | 'copy_summary';
export type PlanAssumption = 'regular' | 'direct';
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
    annualTaxSavedInr: number;
    horizonTaxSavedInr: number;
    bucket1CashNeededInr: number;
    bucket1SharePct: number;
    netLongevityLiftPct: number;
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
        label: 'Sample: ₹50L Built-Up Profit Plan',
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
const SECTION_112A_EXEMPTION_INR = 125000;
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

    // 1. Regular vs. Direct Commission Bleed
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

    // 2. Section 112A Tax-Harvesting Alpha (₹1.25L/FY @ 13.0% effective LTCG)
    const gainShare = unrealizedGainPct / 100;
    const annualRealizedBase = monthlyWithdrawal > 0
        ? monthlyWithdrawal * 12 * gainShare
        : corpus * 0.08;
    const harvestableBasePerYear = Math.min(
        SECTION_112A_EXEMPTION_INR,
        Math.max(annualRealizedBase, Math.min(corpus * gainShare, SECTION_112A_EXEMPTION_INR))
    );
    const annualTaxSavedInr = Math.round(harvestableBasePerYear * EFFECTIVE_LTCG_RATE);
    const horizonTaxSavedInr = Math.round(annualTaxSavedInr * years);

    // 3. 36-Month Crash Buffer Rule (Bucket-1 Liquid/Arbitrage)
    const bucket1CashNeededInr = Math.round(monthlyWithdrawal * 36);
    const bucket1SharePct = corpus > 0
        ? Math.min(100, Math.round((bucket1CashNeededInr / corpus) * 1000) / 10)
        : 0;

    // 4. Total Net Longevity Lift % (strictly relative, safe for sharing)
    const totalAlphaInr = horizonFeeDragInr + horizonTaxSavedInr;
    const netLongevityLiftPct = corpus > 0
        ? Math.round((totalAlphaInr / corpus) * 1000) / 10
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
        annualTaxSavedInr,
        horizonTaxSavedInr,
        bucket1CashNeededInr,
        bucket1SharePct,
        netLongevityLiftPct,
        corpusBucket: getCorpusBucket(corpus),
    };
}

export function buildAnonymizedShareText(snapshot: ProDossierSnapshot, shareUrl: string): string {
    const feeLine = snapshot.isRegularPlan
        ? `avoiding extra Regular fund charges (~0.85%/yr) + `
        : `keeping lower-fee Direct funds + `;

    return `Checked my ${snapshot.years}-yr retirement withdrawal plan on sipswpcalculator.com: ${feeLine}using the yearly tax-free profit limit (₹1.25L/yr, 12.5% tax above ₹1.25L) adds ~+${snapshot.netLongevityLiftPct.toFixed(1)}% indicative plan efficiency (3-year cash cushion: ${snapshot.bucket1SharePct.toFixed(1)}% safe cash for bad market years). Indicative check without uploading files: ${shareUrl}`;
}

export function detectPotentialPii(note: string): string | null {
    const trimmed = note.trim();
    if (!trimmed) return null;

    if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(trimmed)) {
        return 'Looks like an email address — please remove personal contact info (100% zero-PII feedback).';
    }
    if (/(?:\+?\d[\d\s-]{8,14}\d)/.test(trimmed)) {
        return 'Looks like a phone number — please remove personal contact numbers before submitting.';
    }
    if (/\b[A-Z]{5}[0-9]{4}[A-Z]\b/i.test(trimmed)) {
        return 'Looks like a PAN identifier — please keep feedback completely anonymous.';
    }
    return null;
}
