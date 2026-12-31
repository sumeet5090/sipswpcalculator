import type { ParsedFundScheme, PlanKind, PortfolioFeeSummary } from '../CheckupTypes.ts';
import { REGULAR_ER_GAP_BY_CATEGORY, computeCompoundedFeeDrag } from '../CasParserHelpers.ts';
import { XirrEngine } from '../XirrEngine.ts';

export function assignCasOwnerLabel(
    schemes: ReadonlyArray<ParsedFundScheme>,
    ownerLabel: string,
    prefixId: string = 'member'
): ParsedFundScheme[] {
    const cleanOwner = ownerLabel.trim() || 'Primary Holder';
    return schemes.map((s, idx) => ({
        ...s,
        id: `${prefixId}-${idx + 1}-${s.id}`,
        ownerLabel: cleanOwner,
        lots: s.lots.map((l) => ({
            ...l,
            ownerLabel: cleanOwner,
        })),
    }));
}

export function toggleCasSchemePlan(scheme: ParsedFundScheme, nextPlan: PlanKind): ParsedFundScheme {
    const erGap = nextPlan === 'regular' ? REGULAR_ER_GAP_BY_CATEGORY[scheme.category] : 0;
    return {
        ...scheme,
        plan: nextPlan,
        regularErGapPct: erGap,
        annualExtraFeeInr: nextPlan === 'regular' ? Math.round(scheme.currentValue * (erGap / 100)) : 0,
        horizonExtraFeeInr: computeCompoundedFeeDrag(scheme.currentValue, erGap, 10, 11),
    };
}

export function summarizeCasPortfolio(
    schemes: ReadonlyArray<ParsedFundScheme>,
    asOfDateIso: string = new Date().toISOString().slice(0, 10)
): PortfolioFeeSummary {
    let totalCorpusInr = 0;
    let totalInvestedInr = 0;
    let regularCorpusInr = 0;
    let directCorpusInr = 0;
    let annualExtraFeeInr = 0;
    let tenYearFeeImpactInr = 0;
    let twentyYearFeeImpactInr = 0;
    let regularSchemeCount = 0;
    let hasUndatedHoldings = false;
    const combinedCashflows: Array<{ date: string; amount: number }> = [];

    for (const s of schemes) {
        totalCorpusInr += s.currentValue;
        totalInvestedInr += s.investedCost;
        if (s.hasPurchaseDates === false || s.lots.some((l) => l.isUndatedLot === true)) {
            hasUndatedHoldings = true;
        }
        if (s.plan === 'regular') {
            regularCorpusInr += s.currentValue;
            regularSchemeCount++;
            annualExtraFeeInr += s.annualExtraFeeInr;
            tenYearFeeImpactInr += computeCompoundedFeeDrag(s.currentValue, s.regularErGapPct, 10, 11);
            twentyYearFeeImpactInr += computeCompoundedFeeDrag(s.currentValue, s.regularErGapPct, 20, 11);
        } else {
            directCorpusInr += s.currentValue;
        }
        if (s.hasPurchaseDates !== false) {
            for (const tx of s.transactions) {
                combinedCashflows.push({
                    date: tx.date,
                    amount: tx.type === 'buy' ? -Math.abs(tx.amountInr) : Math.abs(tx.amountInr),
                });
            }
        }
    }

    const portfolioXirrPct = (!hasUndatedHoldings && totalCorpusInr > 0 && combinedCashflows.length > 0)
        ? (() => {
            combinedCashflows.push({
                date: asOfDateIso,
                amount: totalCorpusInr,
            });
            return XirrEngine.calculate(combinedCashflows);
        })()
        : null;

    return {
        totalCorpusInr: Math.round(totalCorpusInr),
        totalInvestedInr: Math.round(totalInvestedInr),
        totalProfitInr: Math.round(totalCorpusInr - totalInvestedInr),
        regularCorpusInr: Math.round(regularCorpusInr),
        directCorpusInr: Math.round(directCorpusInr),
        regularSharePct: totalCorpusInr > 0 ? Math.round((regularCorpusInr / totalCorpusInr) * 1000) / 10 : 0,
        annualExtraFeeInr: Math.round(annualExtraFeeInr),
        tenYearFeeImpactInr: Math.round(tenYearFeeImpactInr),
        twentyYearFeeImpactInr: Math.round(twentyYearFeeImpactInr),
        portfolioXirrPct,
        schemeCount: schemes.length,
        regularSchemeCount,
        hasUndatedHoldings,
    };
}
