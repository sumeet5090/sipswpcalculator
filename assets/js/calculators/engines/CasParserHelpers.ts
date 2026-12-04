import type {
    AssetCategory,
    CasTransaction,
    HoldingLot,
    PlanKind,
} from './CheckupTypes.ts';

export const REGULAR_ER_GAP_BY_CATEGORY: Record<AssetCategory, number> = {
    equity: 0.85,
    hybrid: 0.65,
    debt: 0.45,
};

export const MS_PER_DAY = 86400000;

const MONTH_MAP: Record<string, number> = {
    jan: 0,
    feb: 1,
    mar: 2,
    apr: 3,
    may: 4,
    jun: 5,
    jul: 6,
    aug: 7,
    sep: 8,
    oct: 9,
    nov: 10,
    dec: 11,
};

export function parseIndianCasDate(raw: string): string | null {
    const clean = raw.trim().replace(/\s+\d{1,2}:\d{2}(?::\d{2})?.*$/, '');
    if (!clean) return null;

    // DD-MMM-YYYY or DD/MMM/YYYY
    const m1 = /^(\d{1,2})[-/]([A-Za-z]{3})[-/](\d{4})$/.exec(clean);
    if (m1) {
        const day = parseInt(m1[1], 10);
        const month = MONTH_MAP[m1[2].toLowerCase()];
        const year = parseInt(m1[3], 10);
        if (month !== undefined && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
            const d = new Date(Date.UTC(year, month, day));
            if (!Number.isNaN(d.getTime())) {
                return d.toISOString().slice(0, 10);
            }
        }
    }

    // YYYY-MM-DD
    const m2 = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(clean);
    if (m2) {
        const year = parseInt(m2[1], 10);
        const month = parseInt(m2[2], 10) - 1;
        const day = parseInt(m2[3], 10);
        if (month >= 0 && month <= 11 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
            const d = new Date(Date.UTC(year, month, day));
            if (!Number.isNaN(d.getTime())) {
                return d.toISOString().slice(0, 10);
            }
        }
    }

    // DD-MM-YYYY or DD/MM/YYYY
    const m3 = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(clean);
    if (m3) {
        const day = parseInt(m3[1], 10);
        const month = parseInt(m3[2], 10) - 1;
        const year = parseInt(m3[3], 10);
        if (month >= 0 && month <= 11 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
            const d = new Date(Date.UTC(year, month, day));
            if (!Number.isNaN(d.getTime())) {
                return d.toISOString().slice(0, 10);
            }
        }
    }

    return null;
}

export function detectPlanKind(schemeHeaderText: string, defaultPlan: PlanKind = 'regular'): PlanKind {
    if (/\bdirect\b/i.test(schemeHeaderText)) {
        return 'direct';
    }
    if (/\bregular\b/i.test(schemeHeaderText) || /\bARN[-\s]*\d+/i.test(schemeHeaderText)) {
        return 'regular';
    }
    return defaultPlan;
}

export function detectAssetCategory(schemeName: string): AssetCategory {
    if (/\b(liquid|overnight|money market|gilt|short duration|corporate bond|banking & psu|psu debt|debt fund|treasury|credit risk|floater|dynamic bond|ultra short|low duration|arbitrage)\b/i.test(schemeName)) {
        return 'debt';
    }
    if (/\b(hybrid|balanced|multi asset|equity savings|conservative hybrid|aggressive hybrid|baf|balanced advantage)\b/i.test(schemeName)) {
        return 'hybrid';
    }
    return 'equity';
}

export function parseIndianNumberToken(token: string): number {
    const cleaned = token.replace(/[₹,\s]/g, '').trim();
    if (!cleaned) return Number.NaN;
    const isParenNeg = /^\(([^)]+)\)$/.test(cleaned);
    const unsignedStr = isParenNeg ? cleaned.slice(1, -1) : cleaned;
    const val = parseFloat(unsignedStr);
    if (!Number.isFinite(val)) return Number.NaN;
    return isParenNeg ? -val : val;
}

export function computeCompoundedFeeDrag(
    corpusInr: number,
    erGapPct: number,
    years: number = 10,
    grossReturnPct: number = 11
): number {
    if (erGapPct <= 0 || corpusInr <= 0 || years <= 0) return 0;
    const rDirect = grossReturnPct / 100;
    const rRegular = Math.max(0.01, (grossReturnPct - erGapPct) / 100);
    const fvDirect = corpusInr * Math.pow(1 + rDirect, years);
    const fvRegular = corpusInr * Math.pow(1 + rRegular, years);
    return Math.max(0, Math.round(fvDirect - fvRegular));
}

export function normalizeSchemeMatchKey(name: string): string {
    return name
        .toLowerCase()
        .replace(/\b(direct|regular|plan|option|growth|idcw|dividend|mf|fund)\b/g, ' ')
        .replace(/[^a-z0-9]/g, '');
}

export function buildFifoLotsForScheme(
    schemeId: string,
    fundName: string,
    folio: string,
    category: AssetCategory,
    transactions: ReadonlyArray<CasTransaction>,
    currentNav: number,
    asOfDateIso: string
): HoldingLot[] {
    interface RawLot {
        date: string;
        units: number;
        buyNav: number;
    }

    const queue: RawLot[] = [];
    const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date));

    for (const tx of sorted) {
        if (tx.type === 'buy' && tx.units > 0) {
            const nav = tx.nav > 0 ? tx.nav : Math.abs(tx.amountInr) / Math.max(0.0001, tx.units);
            queue.push({
                date: tx.date,
                units: tx.units,
                buyNav: nav,
            });
        } else if (tx.type === 'sell' && tx.units < 0) {
            let toRedeem = Math.abs(tx.units);
            while (toRedeem > 0.0001 && queue.length > 0) {
                const head = queue[0];
                if (head.units <= toRedeem + 0.0001) {
                    toRedeem -= head.units;
                    queue.shift();
                } else {
                    head.units -= toRedeem;
                    toRedeem = 0;
                }
            }
        }
    }

    const asOfMs = new Date(asOfDateIso).getTime();
    return queue.map((q, idx) => {
        const units = Math.round(q.units * 1000) / 1000;
        const costValue = Math.round(units * q.buyNav);
        const currentValue = Math.round(units * currentNav);
        const holdingMs = asOfMs - new Date(q.date).getTime();
        const holdingDays = Math.max(1, Math.floor(holdingMs / MS_PER_DAY));
        const isLongTerm = category === 'debt' ? false : holdingDays > 365;
        return {
            id: `${schemeId}-lot-${idx + 1}`,
            fundName,
            folio,
            category,
            purchaseDate: q.date,
            units,
            buyNav: Math.round(q.buyNav * 100) / 100,
            currentNav: Math.round(currentNav * 100) / 100,
            costValue,
            currentValue,
            gainInr: currentValue - costValue,
            holdingDays,
            isLongTerm,
            taxCategory: isLongTerm ? 'ltcg' : 'stcg',
        };
    });
}
