import type { HoldingLot, ParsedFundScheme } from './CheckupTypes.ts';

export interface HarvestRecommendation {
    ownerLabel: string;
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

export interface OwnerTaxBreakdown {
    ownerLabel: string;
    limitInr: number;
    harvestedGainInr: number;
    switchAmountInr: number;
    taxSavedInr: number;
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
    ownerBreakdown: OwnerTaxBreakdown[];
    hasUndatedHoldings?: boolean;
    undatedSchemesCount?: number;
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

        // Flatten all dated non-empty lots sorted by purchaseDate ascending (Oldest Shares First / FIFO).
        // Schemes/lots missing purchase dates are never promoted to >12m LTCG eligibility.
        const allLots: HoldingLot[] = [];
        let undatedSchemesCount = 0;
        let hasUndatedLots = false;
        for (const scheme of schemes) {
            if (scheme.hasPurchaseDates === false) {
                undatedSchemesCount++;
                continue;
            }
            if (scheme.lots.length > 0) {
                for (const lot of scheme.lots) {
                    if (lot.isUndatedLot) {
                        hasUndatedLots = true;
                        continue;
                    }
                    if (lot.units > 0.0001 && lot.currentValue > 1) {
                        allLots.push(lot);
                    }
                }
            } else if (scheme.currentValue > 1) {
                const gain = Math.round(scheme.currentValue - scheme.investedCost);
                allLots.push({
                    id: `${scheme.id}-synth`,
                    ownerLabel: scheme.ownerLabel || 'Primary Holder',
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

        // Group exemption room and embedded LTCG per distinct family member / PAN holder (each gets ₹1.25L/yr)
        const ownerRooms = new Map<string, number>();
        const ownerLimitMap = new Map<string, number>();
        const ownerEmbeddedMap = new Map<string, number>();
        const ownerStats = new Map<string, OwnerTaxBreakdown>();
        let firstOwnerAssigned = false;

        for (const lot of allLots) {
            const owner = (lot.ownerLabel || 'Primary Holder').trim() || 'Primary Holder';
            if (!ownerRooms.has(owner)) {
                const startRoom = !firstOwnerAssigned ? Math.max(0, baseLimit - safeBooked) : baseLimit;
                const singleFyOwnerLimit = !firstOwnerAssigned
                    ? Math.max(0, TaxHarvestLotEngine.ANNUAL_EXEMPTION_LIMIT - safeBooked)
                    : TaxHarvestLotEngine.ANNUAL_EXEMPTION_LIMIT;
                firstOwnerAssigned = true;
                ownerRooms.set(owner, startRoom);
                ownerLimitMap.set(owner, singleFyOwnerLimit);
                ownerEmbeddedMap.set(owner, 0);
                ownerStats.set(owner, {
                    ownerLabel: owner,
                    limitInr: startRoom,
                    harvestedGainInr: 0,
                    switchAmountInr: 0,
                    taxSavedInr: 0,
                });
            }
            if (lot.isLongTerm && lot.category !== 'debt' && lot.gainInr > 0) {
                ownerEmbeddedMap.set(owner, (ownerEmbeddedMap.get(owner) ?? 0) + lot.gainInr);
            }
        }

        const recommendations: HarvestRecommendation[] = [];
        let recommendedSwitchAmountInr = 0;
        let recommendedHarvestedGainInr = 0;

        for (const lot of allLots) {
            if (!lot.isLongTerm || lot.category === 'debt' || lot.gainInr <= 0 || lot.units <= 0) {
                continue;
            }
            const owner = (lot.ownerLabel || 'Primary Holder').trim() || 'Primary Holder';
            const ownerRoom = ownerRooms.get(owner) ?? 0;
            if (ownerRoom <= 1) continue;

            const ratio = Math.min(1, ownerRoom / lot.gainInr);
            const switchUnits = Math.round(lot.units * ratio * 1000) / 1000;
            const switchAmountInr = Math.round(lot.currentValue * ratio);
            const harvestedGainInr = Math.round(lot.gainInr * ratio);
            if (switchUnits <= 0 || harvestedGainInr <= 0) continue;

            const taxSavedInr = Math.round(harvestedGainInr * effectiveRate);
            recommendations.push({
                ownerLabel: owner,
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
            ownerRooms.set(owner, Math.max(0, ownerRoom - harvestedGainInr));
            const stat = ownerStats.get(owner);
            if (stat) {
                stat.harvestedGainInr += harvestedGainInr;
                stat.switchAmountInr += switchAmountInr;
                stat.taxSavedInr += taxSavedInr;
            }
        }

        let remainingRoom = 0;
        ownerRooms.forEach((r) => {
            remainingRoom += r;
        });
        const ownerBreakdown = Array.from(ownerStats.values());

        let taxWithoutHarvestInr = 0;
        let taxAfterHarvestInr = 0;
        if (ownerStats.size > 0) {
            ownerStats.forEach((stat, owner) => {
                const embedded = ownerEmbeddedMap.get(owner) ?? 0;
                const ownerAnnualLimit = ownerLimitMap.get(owner) ?? TaxHarvestLotEngine.ANNUAL_EXEMPTION_LIMIT;
                taxWithoutHarvestInr += Math.round(Math.max(0, embedded - ownerAnnualLimit) * effectiveRate);
                taxAfterHarvestInr += Math.round(
                    Math.max(0, Math.max(0, embedded - stat.harvestedGainInr) - ownerAnnualLimit) * effectiveRate
                );
            });
        } else {
            taxWithoutHarvestInr = Math.round(
                Math.max(0, totalEmbeddedLtcgInr - TaxHarvestLotEngine.ANNUAL_EXEMPTION_LIMIT) * effectiveRate
            );
            const postHarvestRemainingGain = Math.max(0, totalEmbeddedLtcgInr - recommendedHarvestedGainInr);
            taxAfterHarvestInr = Math.round(
                Math.max(0, postHarvestRemainingGain - TaxHarvestLotEngine.ANNUAL_EXEMPTION_LIMIT) * effectiveRate
            );
        }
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
            ownerBreakdown,
            hasUndatedHoldings: undatedSchemesCount > 0 || hasUndatedLots,
            undatedSchemesCount,
        };
    }
}
