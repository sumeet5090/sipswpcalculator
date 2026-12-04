export type PlanKind = 'regular' | 'direct';
export type AssetCategory = 'equity' | 'hybrid' | 'debt';
export type BrokerSource = 'cas' | 'coin' | 'groww' | 'angel';

export interface CasTransaction {
    date: string; // ISO YYYY-MM-DD
    description: string;
    amountInr: number; // Buy = negative outflow, Sell = positive inflow
    units: number; // Positive for buy, negative for sell
    nav: number;
    type: 'buy' | 'sell';
}

export interface HoldingLot {
    id: string;
    ownerLabel?: string;
    fundName: string;
    folio: string;
    category: AssetCategory;
    purchaseDate: string; // ISO YYYY-MM-DD
    units: number;
    buyNav: number;
    currentNav: number;
    costValue: number;
    currentValue: number;
    gainInr: number;
    holdingDays: number;
    isLongTerm: boolean;
    taxCategory: 'ltcg' | 'stcg';
    isUndatedLot?: boolean;
}

export interface ParsedFundScheme {
    id: string;
    ownerLabel?: string;
    folio: string;
    fundName: string;
    isin: string;
    plan: PlanKind;
    category: AssetCategory;
    closingUnits: number;
    currentNav: number;
    investedCost: number;
    currentValue: number;
    xirrPct: number | null;
    hasPurchaseDates?: boolean;
    sourceBroker?: BrokerSource;
    regularErGapPct: number;
    annualExtraFeeInr: number;
    horizonExtraFeeInr: number;
    lots: HoldingLot[];
    transactions: CasTransaction[];
}

export interface PortfolioFeeSummary {
    totalCorpusInr: number;
    totalInvestedInr: number;
    totalProfitInr: number;
    regularCorpusInr: number;
    directCorpusInr: number;
    regularSharePct: number;
    annualExtraFeeInr: number;
    tenYearFeeImpactInr: number;
    twentyYearFeeImpactInr: number;
    portfolioXirrPct: number | null;
    schemeCount: number;
    regularSchemeCount: number;
    hasUndatedHoldings?: boolean;
}
