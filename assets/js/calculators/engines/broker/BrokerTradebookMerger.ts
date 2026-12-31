import type { HoldingLot, ParsedFundScheme } from '../CheckupTypes.ts';
import { normalizeSchemeMatchKey } from '../CasParserHelpers.ts';
import { XirrEngine } from '../XirrEngine.ts';

export interface TradebookMergeSummary {
    schemes: ParsedFundScheme[];
    matchedSchemesCount: number;
    partialEarlierSchemesCount: number;
    unmatchedTradebookSchemesCount: number;
}

/**
 * Reconciles Zerodha Console Tradebook FIFO buy/sell dates onto existing Console Holdings schemes
 * without ever overwriting authoritative Holdings quantity or live valuation.
 * Any unmatched units from before a partial Tradebook start date are placed in an explicit undated residual lot.
 */
export function mergeTradebookIntoHoldings(
    holdings: ReadonlyArray<ParsedFundScheme>,
    tradebookSchemes: ReadonlyArray<ParsedFundScheme>,
    asOfDateIso: string = new Date().toISOString().slice(0, 10)
): TradebookMergeSummary {
    const tbByIsin = new Map<string, ParsedFundScheme>();
    const tbByName = new Map<string, ParsedFundScheme>();

    for (const tb of tradebookSchemes) {
        if (tb.isin) tbByIsin.set(tb.isin.toUpperCase(), tb);
        const norm = normalizeSchemeMatchKey(tb.fundName);
        if (norm) tbByName.set(norm, tb);
    }

    const matchedTbIds = new Set<string>();
    let matchedSchemesCount = 0;
    let partialEarlierSchemesCount = 0;

    const merged = holdings.map((holding) => {
        const match = (holding.isin ? tbByIsin.get(holding.isin.toUpperCase()) : undefined)
            || tbByName.get(normalizeSchemeMatchKey(holding.fundName));
        if (!match || match.lots.length === 0) {
            return holding;
        }

        matchedTbIds.add(match.id);
        matchedSchemesCount++;

        const sortedLots = [...match.lots].sort((a, b) => a.purchaseDate.localeCompare(b.purchaseDate));
        const targetUnits = holding.closingUnits > 0 ? holding.closingUnits : match.closingUnits;
        const liveNav = holding.currentNav > 0
            ? holding.currentNav
            : (targetUnits > 0 ? holding.currentValue / targetUnits : match.currentNav);

        const tbTotalUnits = sortedLots.reduce((sum, l) => sum + l.units, 0);
        let excessUnitsToDrop = Math.max(0, tbTotalUnits - targetUnits);
        const reconciledDatedLots: HoldingLot[] = [];

        for (const tbLot of sortedLots) {
            if (tbLot.units <= 0.0001) continue;
            let keptUnits = tbLot.units;
            if (excessUnitsToDrop > 0.0001) {
                if (keptUnits <= excessUnitsToDrop + 0.0001) {
                    excessUnitsToDrop -= keptUnits;
                    continue;
                }
                keptUnits -= excessUnitsToDrop;
                excessUnitsToDrop = 0;
            }
            keptUnits = Math.round(keptUnits * 1000) / 1000;
            if (keptUnits <= 0.0001) continue;

            const costValue = Math.round(keptUnits * tbLot.buyNav);
            const currentValue = Math.round(keptUnits * liveNav);
            reconciledDatedLots.push({
                ...tbLot,
                id: `${holding.id}-lot-${reconciledDatedLots.length + 1}`,
                ownerLabel: holding.ownerLabel ?? tbLot.ownerLabel,
                fundName: holding.fundName,
                folio: holding.folio,
                category: holding.category,
                units: keptUnits,
                currentNav: Math.round(liveNav * 100) / 100,
                costValue,
                currentValue,
                gainInr: currentValue - costValue,
            });
        }

        const matchedUnits = reconciledDatedLots.reduce((sum, l) => sum + l.units, 0);
        const unmatchedUnits = Math.round((targetUnits - matchedUnits) * 1000) / 1000;
        const finalLots: HoldingLot[] = [...reconciledDatedLots];

        let hasPartialEarlierBalance = false;
        if (unmatchedUnits > 0.01) {
            hasPartialEarlierBalance = true;
            partialEarlierSchemesCount++;

            const matchedCost = reconciledDatedLots.reduce((sum, l) => sum + l.costValue, 0);
            const matchedCurVal = reconciledDatedLots.reduce((sum, l) => sum + l.currentValue, 0);
            const residualCost = Math.max(0, Math.round(holding.investedCost - matchedCost));
            const residualCurVal = Math.max(0, Math.round(holding.currentValue - matchedCurVal));
            const residualBuyNav = unmatchedUnits > 0 ? Math.round((residualCost / unmatchedUnits) * 100) / 100 : 0;

            finalLots.push({
                id: `${holding.id}-earlier-balance`,
                ownerLabel: holding.ownerLabel,
                fundName: holding.fundName,
                folio: 'Earlier Balance (Pre-Tradebook)',
                category: holding.category,
                purchaseDate: 'Undated (Prior)',
                units: unmatchedUnits,
                buyNav: residualBuyNav,
                currentNav: Math.round(liveNav * 100) / 100,
                costValue: residualCost,
                currentValue: residualCurVal,
                gainInr: residualCurVal - residualCost,
                holdingDays: 0,
                isLongTerm: false,
                taxCategory: 'stcg',
                isUndatedLot: true,
            });
        }

        const exactXirr = !hasPartialEarlierBalance && match.transactions.length > 0
            ? XirrEngine.calculateForScheme(match.transactions, holding.currentValue, asOfDateIso)
            : null;

        return {
            ...holding,
            lots: finalLots,
            transactions: match.transactions,
            hasPurchaseDates: reconciledDatedLots.length > 0,
            xirrPct: exactXirr,
        };
    });

    const unmatchedTradebookSchemesCount = tradebookSchemes.filter((tb) => !matchedTbIds.has(tb.id)).length;

    return {
        schemes: merged,
        matchedSchemesCount,
        partialEarlierSchemesCount,
        unmatchedTradebookSchemesCount,
    };
}
