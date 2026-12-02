import { XirrEngine } from './XirrEngine.ts';
import type {
    AssetCategory,
    CasTransaction,
    HoldingLot,
    ParsedFundScheme,
    PlanKind,
    PortfolioFeeSummary,
} from './CheckupTypes.ts';

export type CasPdfParseStatus =
    | 'ok'
    | 'needs_password'
    | 'wrong_password'
    | 'no_schemes_found'
    | 'error';

export interface ParsedCasResult {
    status: CasPdfParseStatus;
    schemes: ParsedFundScheme[];
    pageCount: number;
    errorMessage?: string;
}

export interface CsvHoldingRow {
    fundName: string;
    plan: PlanKind;
    category: AssetCategory;
    investedCost: number;
    currentValue: number;
    purchaseDate: string;
}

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

const REGULAR_ER_GAP_BY_CATEGORY: Record<AssetCategory, number> = {
    equity: 0.85,
    hybrid: 0.65,
    debt: 0.45,
};

const MS_PER_DAY = 86400000;

interface InternalSchemeBlock {
    folio: string;
    fundName: string;
    isin: string;
    plan: PlanKind;
    category: AssetCategory;
    transactions: CasTransaction[];
    openingUnits: number | null;
    closingUnits: number | null;
    currentNav: number | null;
    currentValue: number | null;
    investedCost: number | null;
}

function normalizeWorkerUrl(rawUrl: string): string {
    if (
        typeof import.meta !== 'undefined'
        && typeof import.meta.url === 'string'
        && import.meta.url.includes('/dist/')
        && rawUrl.startsWith('/assets/')
    ) {
        return `/dist${rawUrl}`;
    }
    return rawUrl;
}

export function parseIndianCasDate(raw: string): string | null {
    const clean = raw.trim();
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
        const d = new Date(Date.UTC(year, month, day));
        if (!Number.isNaN(d.getTime())) {
            return d.toISOString().slice(0, 10);
        }
    }

    // DD-MM-YYYY or DD/MM/YYYY
    const m3 = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(clean);
    if (m3) {
        const day = parseInt(m3[1], 10);
        const month = parseInt(m3[2], 10) - 1;
        const year = parseInt(m3[3], 10);
        if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
            const d = new Date(Date.UTC(year, month, day));
            if (!Number.isNaN(d.getTime())) {
                return d.toISOString().slice(0, 10);
            }
        }
    }

    return null;
}

export function detectPlanKind(schemeHeaderText: string): PlanKind {
    if (/\bdirect\b/i.test(schemeHeaderText)) {
        return 'direct';
    }
    if (/\bregular\b/i.test(schemeHeaderText) || /\bARN[-\s]*\d+/i.test(schemeHeaderText)) {
        return 'regular';
    }
    return 'regular';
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

function parseIndianNumberToken(token: string): number {
    const cleaned = token.replace(/[₹,\s]/g, '').trim();
    const isParenNeg = /^\(([^)]+)\)$/.test(cleaned);
    const unsignedStr = isParenNeg ? cleaned.slice(1, -1) : cleaned;
    const val = parseFloat(unsignedStr);
    if (!Number.isFinite(val)) return Number.NaN;
    return isParenNeg ? -val : val;
}

function buildFifoLotsForScheme(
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

function finalizeScheme(block: InternalSchemeBlock, index: number, asOfDateIso: string): ParsedFundScheme | null {
    const openingUnits = block.openingUnits !== null && block.openingUnits > 0.0001 ? block.openingUnits : 0;
    const netTxUnits = block.transactions.reduce((acc, tx) => acc + tx.units, 0);
    const closingUnits = block.closingUnits !== null && block.closingUnits >= 0
        ? block.closingUnits
        : Math.max(0, openingUnits + netTxUnits);

    let lastBuyNav = 100;
    for (let i = block.transactions.length - 1; i >= 0; i--) {
        if (block.transactions[i].nav > 0) {
            lastBuyNav = block.transactions[i].nav;
            break;
        }
    }

    const currentNav = block.currentNav !== null && block.currentNav > 0
        ? block.currentNav
        : (block.currentValue !== null && closingUnits > 0.01 ? block.currentValue / closingUnits : lastBuyNav);

    const currentValue = block.currentValue !== null && block.currentValue >= 0
        ? block.currentValue
        : closingUnits * currentNav;

    if (currentValue < 1 && closingUnits < 0.01) {
        return null;
    }

    // Seed partial-period CAS statements with Opening Unit Balance lot so FIFO redemptions stay balanced
    const transactionsForFifo = [...block.transactions];
    if (openingUnits > 0.0001) {
        const sortedTxDates = transactionsForFifo.map((t) => t.date).sort();
        const anchorDateMs = sortedTxDates.length > 0
            ? new Date(sortedTxDates[0]).getTime() - 400 * MS_PER_DAY
            : new Date(asOfDateIso).getTime() - 450 * MS_PER_DAY;
        const openingDateIso = new Date(anchorDateMs).toISOString().slice(0, 10);
        const periodBuysCost = transactionsForFifo
            .filter((t) => t.type === 'buy')
            .reduce((sum, t) => sum + Math.abs(t.amountInr), 0);
        const inferredOpeningCost = block.investedCost !== null && block.investedCost > periodBuysCost
            ? block.investedCost - periodBuysCost
            : openingUnits * (transactionsForFifo[0]?.nav || currentNav);
        const openingNav = Math.max(1, inferredOpeningCost / openingUnits);
        transactionsForFifo.unshift({
            date: openingDateIso,
            description: 'Opening Balance (Prior Period Units)',
            amountInr: -Math.abs(Math.round(openingUnits * openingNav)),
            units: openingUnits,
            nav: openingNav,
            type: 'buy',
        });
    }

    const schemeId = `cas-${index + 1}`;
    const lots = transactionsForFifo.length > 0
        ? buildFifoLotsForScheme(schemeId, block.fundName, block.folio, block.category, transactionsForFifo, currentNav, asOfDateIso)
        : [{
            id: `${schemeId}-lot-1`,
            fundName: block.fundName,
            folio: block.folio,
            category: block.category,
            purchaseDate: asOfDateIso,
            units: Math.round(closingUnits * 1000) / 1000,
            buyNav: Math.round(currentNav * 100) / 100,
            currentNav: Math.round(currentNav * 100) / 100,
            costValue: Math.round(block.investedCost ?? currentValue),
            currentValue: Math.round(currentValue),
            gainInr: Math.round(currentValue - (block.investedCost ?? currentValue)),
            holdingDays: 420,
            isLongTerm: block.category !== 'debt',
            taxCategory: block.category !== 'debt' ? 'ltcg' as const : 'stcg' as const,
        }];

    const lotsCost = lots.reduce((sum, lot) => sum + lot.costValue, 0);
    const investedCost = block.investedCost !== null && block.investedCost > 0
        ? Math.round(block.investedCost)
        : Math.max(1, Math.round(lotsCost));

    const xirrPct = XirrEngine.calculateForScheme(transactionsForFifo, currentValue, asOfDateIso);
    const regularErGapPct = block.plan === 'regular' ? REGULAR_ER_GAP_BY_CATEGORY[block.category] : 0;
    const annualExtraFeeInr = block.plan === 'regular' ? Math.round(currentValue * (regularErGapPct / 100)) : 0;
    const horizonExtraFeeInr = CasParserEngine.computeCompoundedFeeDrag(currentValue, regularErGapPct, 10, 11);

    return {
        id: schemeId,
        folio: block.folio || 'Folio N/A',
        fundName: block.fundName,
        isin: block.isin,
        plan: block.plan,
        category: block.category,
        closingUnits: Math.round(closingUnits * 1000) / 1000,
        currentNav: Math.round(currentNav * 100) / 100,
        investedCost,
        currentValue: Math.round(currentValue),
        xirrPct,
        regularErGapPct,
        annualExtraFeeInr,
        horizonExtraFeeInr,
        lots,
        transactions: transactionsForFifo,
    };
}

/**
 * Pure TypeScript Browser CAS Statement Parser & Fee Diagnostic Engine.
 * Supports CAMS / KFintech / MFCentral PDFs locally (via lazy-loaded pdfjs-dist)
 * as well as CSV / pasted portfolio holdings. Zero bytes leave the user's device.
 */
export class CasParserEngine {
    public static assignOwnerLabel(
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

    public static toggleSchemePlan(scheme: ParsedFundScheme, nextPlan: PlanKind): ParsedFundScheme {
        const erGap = nextPlan === 'regular' ? REGULAR_ER_GAP_BY_CATEGORY[scheme.category] : 0;
        return {
            ...scheme,
            plan: nextPlan,
            regularErGapPct: erGap,
            annualExtraFeeInr: nextPlan === 'regular' ? Math.round(scheme.currentValue * (erGap / 100)) : 0,
            horizonExtraFeeInr: CasParserEngine.computeCompoundedFeeDrag(scheme.currentValue, erGap, 10, 11),
        };
    }

    public static computeCompoundedFeeDrag(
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

    public static async warmOfflineEngines(): Promise<boolean> {
        try {
            await Promise.all([
                import('pdfjs-dist'),
                import('exceljs'),
            ]);
            const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url').catch(() => null);
            if (workerModule?.default && typeof fetch === 'function') {
                const workerUrl = normalizeWorkerUrl(workerModule.default);
                await fetch(workerUrl, { cache: 'force-cache' }).catch(() => null);
            }
            return true;
        } catch {
            return false;
        }
    }

    public static async parseCasPdfBuffer(
        buffer: ArrayBuffer,
        password?: string,
        onProgress?: (page: number, total: number) => void,
        ownerLabel?: string
    ): Promise<ParsedCasResult> {
        try {
            const pdfjsLib = await import('pdfjs-dist');
            const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
            pdfjsLib.GlobalWorkerOptions.workerSrc = normalizeWorkerUrl(workerModule.default);

            const loadingTask = pdfjsLib.getDocument({
                data: new Uint8Array(buffer),
                password: password && password.length > 0 ? password : undefined,
            });

            const pdf = await loadingTask.promise;
            const totalPages = pdf.numPages;
            const pageLines: string[] = [];

            for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
                onProgress?.(pageNum, totalPages);
                const page = await pdf.getPage(pageNum);
                const content = await page.getTextContent();

                // Group positioned PDF text fragments by row (Y coordinate rounded to ~2pt)
                const rowsMap = new Map<number, Array<{ x: number; text: string }>>();
                for (const item of content.items) {
                    if (!('str' in item) || !item.str.trim()) continue;
                    const y = Math.round((item.transform[5] ?? 0) / 2.5) * 2.5;
                    const x = item.transform[4] ?? 0;
                    const row = rowsMap.get(y) ?? [];
                    row.push({ x, text: item.str });
                    rowsMap.set(y, row);
                }

                const sortedYs = Array.from(rowsMap.keys()).sort((a, b) => b - a);
                for (const y of sortedYs) {
                    const rowItems = rowsMap.get(y) ?? [];
                    rowItems.sort((a, b) => a.x - b.x);
                    pageLines.push(rowItems.map((i) => i.text).join(' ').replace(/\s+/g, ' ').trim());
                }
            }

            const fullText = pageLines.join('\n');
            const rawSchemes = CasParserEngine.parseCasText(fullText);
            const schemes = ownerLabel
                ? CasParserEngine.assignOwnerLabel(rawSchemes, ownerLabel, ownerLabel.toLowerCase().replace(/[^a-z0-9]/g, '') || 'cas')
                : rawSchemes;
            if (schemes.length === 0) {
                return {
                    status: 'no_schemes_found',
                    schemes: [],
                    pageCount: totalPages,
                    errorMessage: 'No mutual fund folios were detected in this PDF. Try a detailed CAMS/KFintech CAS statement or use CSV / manual entry below.',
                };
            }

            return {
                status: 'ok',
                schemes,
                pageCount: totalPages,
            };
        } catch (err: unknown) {
            const errObj = err as { name?: string; code?: number; message?: string };
            if (errObj?.name === 'PasswordException') {
                if (errObj.code === 2) {
                    return {
                        status: 'wrong_password',
                        schemes: [],
                        pageCount: 0,
                        errorMessage: 'Incorrect PDF password. CAMS/KFintech CAS statements usually use your PAN (e.g., ABCDE1234F) or PAN + birth date.',
                    };
                }
                return {
                    status: 'needs_password',
                    schemes: [],
                    pageCount: 0,
                    errorMessage: 'This CAS PDF is password-protected. Enter the PDF password to read it privately on your device.',
                };
            }

            return {
                status: 'error',
                schemes: [],
                pageCount: 0,
                errorMessage: errObj?.message || 'Could not read PDF file. Make sure it is a valid CAMS/KFintech CAS PDF.',
            };
        }
    }

    /**
     * Pure synchronous parser for normalized CAMS / KFintech CAS text lines.
     */
    public static parseCasText(fullText: string, asOfDateIso: string = new Date().toISOString().slice(0, 10)): ParsedFundScheme[] {
        const lines = fullText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const blocks: InternalSchemeBlock[] = [];
        let currentFolio = '';
        let current: InternalSchemeBlock | null = null;

        const flushCurrent = () => {
            if (current) {
                blocks.push(current);
                current = null;
            }
        };

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];

            // Detect Folio No line
            const folioMatch = /Folio\s*(?:No)?\s*:\s*([A-Z0-9/\-]+)/i.exec(line);
            if (folioMatch) {
                currentFolio = folioMatch[1].trim();
            }

            // Detect Scheme Header line containing ISIN or registrar marker
            const isinMatch = /\bISIN\s*:?\s*(INF[A-Z0-9]{9})\b/i.exec(line);
            const hasSchemeMarker = isinMatch !== null
                || (/(?:Direct|Regular)\s*(?:Plan|Option|-\s*Growth|Growth)/i.test(line)
                    && !/^(Closing|Valuation|NAV|Opening|Total\s+Cost|Stamp\s+Duty|\d{1,2}[-/][A-Za-z]{3}[-/]\d{4})/i.test(line)
                    && line.length <= 160);

            if (hasSchemeMarker) {
                flushCurrent();
                const isin = isinMatch ? isinMatch[1].toUpperCase() : '';
                let rawHeader = line;
                const strippedSelf = rawHeader
                    .replace(/ISIN\s*:?\s*INF[A-Z0-9]{9}.*$/i, '')
                    .replace(/\(Advisor:[^)]+\)/gi, '')
                    .replace(/\(Registrar:[^)]+\)/gi, '')
                    .replace(/^[A-Z0-9]{2,8}\s*-\s*/, '')
                    .replace(/[()]/g, '')
                    .replace(/\s+/g, ' ')
                    .trim();
                if (strippedSelf.length < 6 && i > 0 && !/^Folio\s*(?:No)?\s*:/i.test(lines[i - 1])) {
                    rawHeader = `${lines[i - 1]} ${line}`;
                }
                const cleanName = rawHeader
                    .replace(/ISIN\s*:?\s*INF[A-Z0-9]{9}.*$/i, '')
                    .replace(/\(Advisor:[^)]+\)/gi, '')
                    .replace(/\(Registrar:[^)]+\)/gi, '')
                    .replace(/^[A-Z0-9]{2,8}\s*-\s*/, '')
                    .replace(/\s+/g, ' ')
                    .trim();

                current = {
                    folio: currentFolio || 'Folio N/A',
                    fundName: cleanName || (isin ? `Scheme ${isin}` : 'Mutual Fund Scheme'),
                    isin,
                    plan: detectPlanKind(rawHeader),
                    category: detectAssetCategory(cleanName || rawHeader),
                    transactions: [],
                    openingUnits: null,
                    closingUnits: null,
                    currentNav: null,
                    currentValue: null,
                    investedCost: null,
                };
                continue;
            }

            if (!current) continue;

            // Update Advisor / Plan clue if line mentions ARN or Direct/Regular
            if (/Advisor\s*:\s*(?:ARN|Direct)/i.test(line)) {
                current.plan = detectPlanKind(line);
            }

            // Opening Unit Balance (important for financial-year / partial-period CAS)
            const openingUnitsMatch = /Opening\s+Unit\s+Balance\s*:?\s*([\d,]+\.\d+|[\d,]+)/i.exec(line);
            if (openingUnitsMatch) {
                const units = parseIndianNumberToken(openingUnitsMatch[1]);
                if (Number.isFinite(units)) current.openingUnits = units;
            }

            // Closing Unit Balance
            const closingUnitsMatch = /Closing\s+Unit\s+Balance\s*:?\s*([\d,]+\.\d+|[\d,]+)/i.exec(line);
            if (closingUnitsMatch) {
                const units = parseIndianNumberToken(closingUnitsMatch[1]);
                if (Number.isFinite(units)) current.closingUnits = units;
            }

            // Total Cost Value
            const costMatch = /Total\s+Cost\s+Value\s*:?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d+|[\d,]+)/i.exec(line);
            if (costMatch) {
                const cost = parseIndianNumberToken(costMatch[1]);
                if (Number.isFinite(cost)) current.investedCost = cost;
            }

            // NAV
            const navMatch = /NAV\s+(?:on\s+[\dA-Za-z-]+\s*:?\s*)?(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d+)/i.exec(line);
            if (navMatch) {
                const nav = parseIndianNumberToken(navMatch[1]);
                if (Number.isFinite(nav) && nav > 0) current.currentNav = nav;
            }

            // Market Valuation
            const valMatch = /(?:Market\s+)?Valuation\s+(?:on\s+[\dA-Za-z-]+\s*:?\s*)?(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d+|[\d,]+)/i.exec(line);
            if (valMatch) {
                const val = parseIndianNumberToken(valMatch[1]);
                if (Number.isFinite(val)) current.currentValue = val;
            }

            // Transaction rows: DD-MMM-YYYY or DD/MM/YYYY Description Amount Units NAV [Unit Balance]
            const txDateMatch = /^(\d{1,2}[-/][A-Za-z0-9]{2,3}[-/]\d{4})\s+(.+)$/.exec(line);
            if (txDateMatch) {
                const isoDate = parseIndianCasDate(txDateMatch[1]);
                if (!isoDate) continue;

                const rest = txDateMatch[2];
                // Skip pure tax/fee bookkeeping & non-reinvested IDCW cash payouts
                if (/^(?:\*{2,}\s*)?(?:Stamp\s+Duty|STT\s+Paid|Securities\s+Transaction\s+Tax|Address\s+Updated|KYC|(?:Dividend|IDCW)\s+Payout)/i.test(rest)) {
                    continue;
                }

                const numMatches = rest.match(/\(?-?[\d,]+(?:\.\d+)?\)?/g) ?? [];
                const [rawAmount, rawUnits, rawNav] = numMatches;
                if (rawAmount !== undefined && rawUnits !== undefined && rawNav !== undefined) {
                    const amount = parseIndianNumberToken(rawAmount);
                    const units = parseIndianNumberToken(rawUnits);
                    const nav = parseIndianNumberToken(rawNav);
                    if (Number.isFinite(amount) && Number.isFinite(units) && Math.abs(units) > 0.0001) {
                        const isSell = amount < 0 || units < 0 || /\b(redemption|switch\s*-?\s*out|sell)\b/i.test(rest);
                        current.transactions.push({
                            date: isoDate,
                            description: rest.replace(/\s+\(?-?[\d,]+(?:\.\d+)?\)?.*$/, '').trim(),
                            amountInr: isSell ? Math.abs(amount) : -Math.abs(amount),
                            units: isSell ? -Math.abs(units) : Math.abs(units),
                            nav: Number.isFinite(nav) && nav > 0 ? Math.abs(nav) : Math.abs(amount / units),
                            type: isSell ? 'sell' : 'buy',
                        });
                    }
                }
            }
        }

        flushCurrent();

        const finalized: ParsedFundScheme[] = [];
        blocks.forEach((b, idx) => {
            const parsed = finalizeScheme(b, idx, asOfDateIso);
            if (parsed) finalized.push(parsed);
        });
        return finalized;
    }

    public static parseCsvHoldings(
        rawText: string,
        asOfDateIso: string = new Date().toISOString().slice(0, 10)
    ): ParsedFundScheme[] {
        const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const rows: CsvHoldingRow[] = [];

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (i === 0 && /fund\s*name|scheme/i.test(line)) continue;

            const parts = line.includes('\t')
                ? line.split('\t').map((p) => p.trim())
                : line.split(',').map((p) => p.trim());
            if (parts.length < 4) continue;

            const fundName = parts[0] || `Fund ${rows.length + 1}`;
            const planToken = (parts[1] || fundName).toLowerCase();
            const plan: PlanKind = planToken.includes('direct') ? 'direct' : 'regular';

            let categoryRaw = (parts[2] || '').toLowerCase();
            let offset = 0;
            let category: AssetCategory = detectAssetCategory(fundName);
            if (categoryRaw === 'equity' || categoryRaw === 'hybrid' || categoryRaw === 'debt') {
                category = categoryRaw;
            } else if (!Number.isNaN(parseIndianNumberToken(parts[2]))) {
                // Shorthand 4-col format: Fund, Plan, Invested, Current, [Date]
                offset = -1;
            }

            const investedCost = Math.abs(parseIndianNumberToken(parts[3 + offset] || '0'));
            const currentValue = Math.abs(parseIndianNumberToken(parts[4 + offset] || parts[3 + offset] || '0'));
            const rawDate = parts[5 + offset] || '';
            const purchaseDate = parseIndianCasDate(rawDate)
                || new Date(Date.now() - 550 * MS_PER_DAY).toISOString().slice(0, 10);

            if (Number.isFinite(investedCost) && Number.isFinite(currentValue) && currentValue > 0) {
                rows.push({
                    fundName,
                    plan,
                    category,
                    investedCost: Math.max(1, investedCost),
                    currentValue,
                    purchaseDate,
                });
            }
        }

        return CasParserEngine.fromManualRows(rows, asOfDateIso);
    }

    public static fromManualRows(
        rows: ReadonlyArray<CsvHoldingRow>,
        asOfDateIso: string = new Date().toISOString().slice(0, 10)
    ): ParsedFundScheme[] {
        return rows.map((row, idx) => {
            const syntheticNav = 100;
            const buyNav = Math.round((syntheticNav * (row.investedCost / Math.max(1, row.currentValue))) * 100) / 100;
            const units = Math.round((row.currentValue / syntheticNav) * 1000) / 1000;
            const tx: CasTransaction = {
                date: row.purchaseDate,
                description: 'Holding Entry',
                amountInr: -Math.abs(row.investedCost),
                units,
                nav: buyNav,
                type: 'buy',
            };
            const holdingDays = Math.max(1, Math.floor((new Date(asOfDateIso).getTime() - new Date(row.purchaseDate).getTime()) / MS_PER_DAY));
            const isLongTerm = row.category !== 'debt' && holdingDays > 365;
            const schemeId = `manual-${idx + 1}`;
            const erGap = row.plan === 'regular' ? REGULAR_ER_GAP_BY_CATEGORY[row.category] : 0;

            return {
                id: schemeId,
                folio: `FOLIO-${idx + 101}`,
                fundName: row.fundName,
                isin: '',
                plan: row.plan,
                category: row.category,
                closingUnits: units,
                currentNav: syntheticNav,
                investedCost: Math.round(row.investedCost),
                currentValue: Math.round(row.currentValue),
                xirrPct: XirrEngine.calculateForScheme([tx], row.currentValue, asOfDateIso),
                regularErGapPct: erGap,
                annualExtraFeeInr: row.plan === 'regular' ? Math.round(row.currentValue * (erGap / 100)) : 0,
                horizonExtraFeeInr: CasParserEngine.computeCompoundedFeeDrag(row.currentValue, erGap, 10, 11),
                lots: [{
                    id: `${schemeId}-lot-1`,
                    fundName: row.fundName,
                    folio: `FOLIO-${idx + 101}`,
                    category: row.category,
                    purchaseDate: row.purchaseDate,
                    units,
                    buyNav,
                    currentNav: syntheticNav,
                    costValue: Math.round(row.investedCost),
                    currentValue: Math.round(row.currentValue),
                    gainInr: Math.round(row.currentValue - row.investedCost),
                    holdingDays,
                    isLongTerm,
                    taxCategory: isLongTerm ? 'ltcg' : 'stcg',
                }],
                transactions: [tx],
            };
        });
    }

    public static buildSamplePortfolio(sampleKey: 'pre_retiree_regular' | 'ltcg_harvester' | 'nri_rnor_swp'): ParsedFundScheme[] {
        const twoHalfYrsAgo = new Date(Date.now() - 920 * MS_PER_DAY).toISOString().slice(0, 10);
        const eighteenMonthsAgo = new Date(Date.now() - 560 * MS_PER_DAY).toISOString().slice(0, 10);
        const fiveMonthsAgo = new Date(Date.now() - 150 * MS_PER_DAY).toISOString().slice(0, 10);

        if (sampleKey === 'ltcg_harvester') {
            return CasParserEngine.fromManualRows([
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
            return CasParserEngine.fromManualRows([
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

        // Default: pre_retiree_regular (₹75L Realistic Portfolio)
        return CasParserEngine.fromManualRows([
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
                purchaseDate: fiveMonthsAgo,
            },
        ]);
    }

    public static summarizePortfolio(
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
        const combinedCashflows: Array<{ date: string; amount: number }> = [];

        for (const s of schemes) {
            totalCorpusInr += s.currentValue;
            totalInvestedInr += s.investedCost;
            if (s.plan === 'regular') {
                regularCorpusInr += s.currentValue;
                regularSchemeCount++;
                annualExtraFeeInr += s.annualExtraFeeInr;
                tenYearFeeImpactInr += CasParserEngine.computeCompoundedFeeDrag(s.currentValue, s.regularErGapPct, 10, 11);
                twentyYearFeeImpactInr += CasParserEngine.computeCompoundedFeeDrag(s.currentValue, s.regularErGapPct, 20, 11);
            } else {
                directCorpusInr += s.currentValue;
            }
            for (const tx of s.transactions) {
                combinedCashflows.push({
                    date: tx.date,
                    amount: tx.type === 'buy' ? -Math.abs(tx.amountInr) : Math.abs(tx.amountInr),
                });
            }
        }

        if (totalCorpusInr > 0 && combinedCashflows.length > 0) {
            combinedCashflows.push({
                date: asOfDateIso,
                amount: totalCorpusInr,
            });
        }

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
            portfolioXirrPct: XirrEngine.calculate(combinedCashflows),
            schemeCount: schemes.length,
            regularSchemeCount,
        };
    }
}
