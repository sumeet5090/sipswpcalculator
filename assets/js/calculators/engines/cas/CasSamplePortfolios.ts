import type { ParsedFundScheme } from '../CheckupTypes.ts';
import type { CsvHoldingRow } from '../CasParserEngine.ts';

const MS_PER_DAY = 86400000;

export function buildCasSamplePortfolio(
    sampleKey: 'pre_retiree_regular' | 'ltcg_harvester' | 'nri_rnor_swp',
    fromManualRows: (rows: ReadonlyArray<CsvHoldingRow>) => ParsedFundScheme[]
): ParsedFundScheme[] {
    const twoHalfYrsAgo = new Date(Date.now() - 920 * MS_PER_DAY).toISOString().slice(0, 10);
    const eighteenMonthsAgo = new Date(Date.now() - 560 * MS_PER_DAY).toISOString().slice(0, 10);
    const fiveMonthsAgo = new Date(Date.now() - 150 * MS_PER_DAY).toISOString().slice(0, 10);

    if (sampleKey === 'ltcg_harvester') {
        return fromManualRows([
            {
                fundName: 'Nifty 50 Index Fund - Direct Growth',
                plan: 'direct',
                category: 'equity',
                investedCost: 1950000,
                currentValue: 3200000,
                purchaseDate: twoHalfYrsAgo,
            },
            {
                fundName: 'Flexi Cap Equity Fund - Direct Growth',
                plan: 'direct',
                category: 'equity',
                investedCost: 1250000,
                currentValue: 1800000,
                purchaseDate: eighteenMonthsAgo,
            },
        ]);
    }

    if (sampleKey === 'nri_rnor_swp') {
        return fromManualRows([
            {
                fundName: 'Large & Mid Cap Fund - Regular Plan Growth',
                plan: 'regular',
                category: 'equity',
                investedCost: 6800000,
                currentValue: 10500000,
                purchaseDate: twoHalfYrsAgo,
            },
            {
                fundName: 'Balanced Advantage Fund - Regular Plan Growth',
                plan: 'regular',
                category: 'hybrid',
                investedCost: 4200000,
                currentValue: 5500000,
                purchaseDate: eighteenMonthsAgo,
            },
            {
                fundName: 'Arbitrage Fund - Direct Plan Growth',
                plan: 'direct',
                category: 'debt',
                investedCost: 3750000,
                currentValue: 4000000,
                purchaseDate: fiveMonthsAgo,
            },
        ]);
    }

    return fromManualRows([
        {
            fundName: 'Flexi Cap Equity Fund - Regular Plan Growth',
            plan: 'regular',
            category: 'equity',
            investedCost: 2650000,
            currentValue: 4200000,
            purchaseDate: twoHalfYrsAgo,
        },
        {
            fundName: 'Equity & Debt Hybrid Fund - Regular Plan Growth',
            plan: 'regular',
            category: 'hybrid',
            investedCost: 1450000,
            currentValue: 2050000,
            purchaseDate: eighteenMonthsAgo,
        },
        {
            fundName: 'Liquid / Arbitrage Cushion - Direct Growth',
            plan: 'direct',
            category: 'debt',
            investedCost: 1120000,
            currentValue: 1250000,
            purchaseDate: eighteenMonthsAgo,
        },
    ]);
}
