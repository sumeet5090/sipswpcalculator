import type { HoldingLot, ParsedFundScheme } from './CheckupTypes.ts';

export interface HarvestRecommendation {
    fundName: string;
    folio: string;
    purchaseDate: string;
    holdingDays: number;
    totalUnitsInLot: number;
    switchUnits: number;
    switchAmountInr: number;
    harvestedGainInr: number;
    taxSavedInr: number;
    nearExitLoadRisk: boolean;
}

export interface UpcomingLongTermLot {
    fundName: string;
    purchaseDate: string;
    holdingDays: number;
    daysRemainingToLtcg: number;
    currentGainInr: number;
}

export interface TaxHarvestPlanResult {
    annualExemptionLimitInr: number;
    twoFySplitLimitInr: number;
    alreadyBookedLtcgInr: number;
    effectiveTaxRatePct: number;
    totalLongTermUnitsValueInr: number;
    totalEmbeddedLtcgInr: number;
    totalShortTermGainInr: number;
    recommendedSwitchAmountInr: number;
    recommendedHarvestedGainInr: number;
    taxWithoutHarvestInr: number;
    taxAfterHarvestInr: number;
    indicativeTaxSavedInr: number;
    remainingExemptionRoomInr: number;
    allLots: HoldingLot[];
    recommendations: HarvestRecommendation[];
    upcomingLongTermLots: UpcomingLongTermLot[];
}

/**
 * Pure Oldest-Shares-First (FIFO) & Tax-Free Profit Limit Engine.
 * Aligns with Section 198 of Income-tax Act, 2025 (formerly Section 112A):
 * 12.5% LTCG + 4% Health & Education Cess (13.0% effective) above ₹1,25,000/FY.
 */
export class TaxHarvestLotEngine {
    public static readonly ANNUAL_EXEMPTION_LIMIT = 125000;
    public static readonly BASE_LTCG_RATE = 0.125;
    public static readonly CESS_MULTIPLIER = 1.04;

    public static buildHarvestPlan(
        schemes: ReadonlyArray<ParsedFundScheme>,
        includeTwoFySplit: boolean = false,
        includeCess: boolean = true,
        alreadyBookedLtcgInr: number = 0
    ): TaxHarvestPlanResult {
        const effectiveRate = includeCess
            ? TaxHarvestLotEngine.BASE_LTCG_RATE * TaxHarvestLotEngine.CESS_MULTIPLIER
            : TaxHarvestLotEngine.BASE_LTCG_RATE;
        const baseLimit = includeTwoFySplit
            ? TaxHarvestLotEngine.ANNUAL_EXEMPTION_LIMIT * 2
            : TaxHarvestLotEngine.ANNUAL_EXEMPTION_LIMIT;
        const safeBooked = Math.max(0, Math.min(baseLimit, Math.round(alreadyBookedLtcgInr || 0)));

        // Flatten all non-empty lots sorted by purchaseDate ascending (Oldest Shares First / FIFO)
        const allLots: HoldingLot[] = [];
        for (const scheme of schemes) {
            if (scheme.lots.length > 0) {
                for (const lot of scheme.lots) {
                    if (lot.units > 0.0001 && lot.currentValue > 1) {
                        allLots.push(lot);
                    }
                }
            } else if (scheme.currentValue > 1) {
                const gain = Math.round(scheme.currentValue - scheme.investedCost);
                allLots.push({
                    id: `${scheme.id}-synth`,
                    fundName: scheme.fundName,
                    folio: scheme.folio,
                    category: scheme.category,
                    purchaseDate: new Date(Date.now() - 420 * 86400000).toISOString().slice(0, 10),
                    units: scheme.closingUnits > 0 ? scheme.closingUnits : Math.round((scheme.currentValue / 100) * 100) / 100,
                    buyNav: scheme.currentNav > 0 ? scheme.currentNav * (scheme.investedCost / Math.max(1, scheme.currentValue)) : 100,
                    currentNav: scheme.currentNav > 0 ? scheme.currentNav : 100,
                    costValue: scheme.investedCost,
                    currentValue: scheme.currentValue,
                    gainInr: gain,
                    holdingDays: 420,
                    isLongTerm: true,
                    taxCategory: 'ltcg',
                });
            }
        }

        allLots.sort((a, b) => a.purchaseDate.localeCompare(b.purchaseDate));

        let totalLongTermUnitsValueInr = 0;
        let totalEmbeddedLtcgInr = 0;
        let totalShortTermGainInr = 0;
        const upcomingLongTermLots: UpcomingLongTermLot[] = [];

        for (const lot of allLots) {
            if (lot.isLongTerm && lot.category !== 'debt') {
                totalLongTermUnitsValueInr += lot.currentValue;
                if (lot.gainInr > 0) {
                    totalEmbeddedLtcgInr += lot.gainInr;
                }
            } else if (lot.gainInr > 0) {
                totalShortTermGainInr += lot.gainInr;
                if (lot.category !== 'debt' && lot.holdingDays >= 240 && lot.holdingDays <= 365) {
                    upcomingLongTermLots.push({
                        fundName: lot.fundName,
                        purchaseDate: lot.purchaseDate,
                        holdingDays: lot.holdingDays,
                        daysRemainingToLtcg: 366 - lot.holdingDays,
                        currentGainInr: lot.gainInr,
                    });
                }
            }
        }

        // Greedy Oldest-Shares-First harvest up to remaining annual / split tax-free limit
        let remainingRoom = Math.max(0, baseLimit - safeBooked);
        const recommendations: HarvestRecommendation[] = [];
        let recommendedSwitchAmountInr = 0;
        let recommendedHarvestedGainInr = 0;

        for (const lot of allLots) {
            if (remainingRoom <= 1) break;
            if (!lot.isLongTerm || lot.category === 'debt' || lot.gainInr <= 0 || lot.units <= 0) {
                continue;
            }

            const ratio = Math.min(1, remainingRoom / lot.gainInr);
            const switchUnits = Math.round(lot.units * ratio * 1000) / 1000;
            const switchAmountInr = Math.round(lot.currentValue * ratio);
            const harvestedGainInr = Math.round(lot.gainInr * ratio);
            if (switchUnits <= 0 || harvestedGainInr <= 0) continue;

            const taxSavedInr = Math.round(harvestedGainInr * effectiveRate);
            recommendations.push({
                fundName: lot.fundName,
                folio: lot.folio,
                purchaseDate: lot.purchaseDate,
                holdingDays: lot.holdingDays,
                totalUnitsInLot: lot.units,
                switchUnits,
                switchAmountInr,
                harvestedGainInr,
                taxSavedInr,
                nearExitLoadRisk: lot.holdingDays < 380,
            });

            recommendedSwitchAmountInr += switchAmountInr;
            recommendedHarvestedGainInr += harvestedGainInr;
            remainingRoom = Math.max(0, remainingRoom - harvestedGainInr);
        }

        const taxWithoutHarvestInr = Math.round(
            Math.max(0, totalEmbeddedLtcgInr - TaxHarvestLotEngine.ANNUAL_EXEMPTION_LIMIT) * effectiveRate
        );
        const postHarvestRemainingGain = Math.max(0, totalEmbeddedLtcgInr - recommendedHarvestedGainInr);
        const taxAfterHarvestInr = Math.round(
            Math.max(0, postHarvestRemainingGain - TaxHarvestLotEngine.ANNUAL_EXEMPTION_LIMIT) * effectiveRate
        );
        const indicativeTaxSavedInr = Math.round(recommendedHarvestedGainInr * effectiveRate);

        return {
            annualExemptionLimitInr: TaxHarvestLotEngine.ANNUAL_EXEMPTION_LIMIT,
            twoFySplitLimitInr: TaxHarvestLotEngine.ANNUAL_EXEMPTION_LIMIT * 2,
            alreadyBookedLtcgInr: safeBooked,
            effectiveTaxRatePct: Math.round(effectiveRate * 1000) / 10,
            totalLongTermUnitsValueInr: Math.round(totalLongTermUnitsValueInr),
            totalEmbeddedLtcgInr: Math.round(totalEmbeddedLtcgInr),
            totalShortTermGainInr: Math.round(totalShortTermGainInr),
            recommendedSwitchAmountInr: Math.round(recommendedSwitchAmountInr),
            recommendedHarvestedGainInr: Math.round(recommendedHarvestedGainInr),
            taxWithoutHarvestInr,
            taxAfterHarvestInr,
            indicativeTaxSavedInr,
            remainingExemptionRoomInr: Math.round(remainingRoom),
            allLots,
            recommendations,
            upcomingLongTermLots,
        };
    }
}
