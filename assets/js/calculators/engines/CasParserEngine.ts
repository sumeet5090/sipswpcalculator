import { XirrEngine } from './XirrEngine.ts';
import type {
    AssetCategory,
    CasTransaction,
    ParsedFundScheme,
    PlanKind,
    PortfolioFeeSummary,
} from './CheckupTypes.ts';
import {
    REGULAR_ER_GAP_BY_CATEGORY,
    MS_PER_DAY,
    parseIndianCasDate,
    detectPlanKind,
    detectAssetCategory,
    parseIndianNumberToken,
    computeCompoundedFeeDrag,
    buildFifoLotsForScheme,
} from './CasParserHelpers.ts';
import { BrokerReportParser } from './BrokerReportParser.ts';

export { parseIndianCasDate, detectPlanKind, detectAssetCategory };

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
    const hasPurchaseDates = transactionsForFifo.length > 0;
    const lots = hasPurchaseDates
        ? buildFifoLotsForScheme(schemeId, block.fundName, block.folio, block.category, transactionsForFifo, currentNav, asOfDateIso)
        : [];

    const lotsCost = lots.reduce((sum, lot) => sum + lot.costValue, 0);
    const investedCost = block.investedCost !== null && block.investedCost > 0
        ? Math.round(block.investedCost)
        : (lotsCost > 0 ? Math.round(lotsCost) : Math.round(currentValue));

    const xirrPct = hasPurchaseDates
        ? XirrEngine.calculateForScheme(transactionsForFifo, currentValue, asOfDateIso)
        : null;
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
        hasPurchaseDates,
        sourceBroker: 'cas',
        regularErGapPct,
        annualExtraFeeInr,
        horizonExtraFeeInr,
        lots,
        transactions: transactionsForFifo,
    };
}

/**
 * Extracts Demat Mutual Fund holdings from CDSL / NSDL e-CAS PDF text lines.
 * Strictly anchors on Mutual Fund ISINs (INF...) and ignores equity stocks (INE...).
 */
function extractCdslDematSchemes(
    lines: ReadonlyArray<string>,
    alreadyParsedIsins: ReadonlySet<string>,
    startIndex: number
): ParsedFundScheme[] {
    const schemes: ParsedFundScheme[] = [];
    const seenIsins = new Set<string>(alreadyParsedIsins);
    let currentDematAccount = 'Demat CAS';

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        const dpMatch = /(?:DP\s*ID|Client\s*ID|BO\s*ID)\s*:?\s*([A-Z0-9-]{6,20})/i.exec(line);
        if (dpMatch) {
            currentDematAccount = `Demat ${dpMatch[1].trim()}`;
        }

        // Only Mutual Fund ISINs start with INF; equity shares start with INE
        const mfIsinMatch = /\b(INF[A-Z0-9]{9})\b/i.exec(line);
        if (!mfIsinMatch) continue;

        const isin = mfIsinMatch[1].toUpperCase();
        if (seenIsins.has(isin)) continue;

        // Combine current line + up to 2 continuation lines if numbers wrapped onto the next line
        let combined = line;
        for (let lookahead = 1; lookahead <= 2 && i + lookahead < lines.length; lookahead++) {
            const nextLine = lines[i + lookahead];
            if (/\bIN[EF][A-Z0-9]{9}\b/i.test(nextLine)) break;
            if (/^(?:Total|Sub\s*Total|Grand\s*Total|Portfolio\s*Summary|Note:)/i.test(nextLine)) break;
            combined += ' ' + nextLine;
        }

        // Remove ISIN, dates, and trailing numeric columns to isolate the scheme name
        const withoutIsin = combined.replace(new RegExp(isin, 'i'), ' ').trim();
        const trailingNumberTokens = combined
            .replace(new RegExp(isin, 'i'), ' ')
            .replace(/\d{1,2}[-/][A-Za-z0-9]{2,3}[-/]\d{4}/g, ' ')
            .match(/\(?-?[\d,]+(?:\.\d+)?\)?/g) ?? [];

        const nums = trailingNumberTokens
            .map((tok) => parseIndianNumberToken(tok))
            .filter((n) => Number.isFinite(n) && n > 0);

        if (nums.length < 2) continue;

        // Typical CDSL/NSDL MF Demat columns: [Units, NAV, Valuation] or [Units, Cost/NAV, NAV, Valuation] or [Units, Valuation]
        let units = 0;
        let currentNav = 0;
        let currentValue = 0;
        let investedCost = 0;

        if (nums.length >= 4) {
            units = nums[nums.length - 4];
            const midCostOrNav = nums[nums.length - 3];
            const maybeNav = nums[nums.length - 2];
            currentValue = nums[nums.length - 1];
            if (Math.abs(units * maybeNav - currentValue) <= Math.max(50, currentValue * 0.05)) {
                currentNav = maybeNav;
                investedCost = Math.abs(midCostOrNav - maybeNav) > maybeNav * 0.5 && midCostOrNav > 100
                    ? midCostOrNav
                    : currentValue;
            } else {
                currentNav = units > 0 ? currentValue / units : 100;
                investedCost = midCostOrNav > 100 ? midCostOrNav : currentValue;
            }
        } else if (nums.length === 3) {
            units = nums[0];
            const second = nums[1];
            const third = nums[2];
            if (Math.abs(units * second - third) <= Math.max(50, third * 0.05)) {
                currentNav = second;
                currentValue = third;
            } else {
                currentValue = third;
                investedCost = second;
                currentNav = units > 0 ? currentValue / units : 100;
            }
        } else {
            units = nums[0];
            currentValue = nums[1];
            currentNav = units > 0 ? currentValue / units : 100;
        }

        if (currentValue < 10) continue;
        if (investedCost <= 0) investedCost = currentValue;

        const cleanName = withoutIsin
            .replace(/\(?-?[\d,]+(?:\.\d+)?\)?/g, ' ')
            .replace(/[-–—\s]+/g, ' ')
            .replace(/\b(INR|Rs\.?|Folio\s*No\.?|Closing|Units|NAV|Valuation)\b/gi, ' ')
            .replace(/\s+/g, ' ')
            .trim() || `Mutual Fund ${isin}`;

        seenIsins.add(isin);
        const category = detectAssetCategory(cleanName);
        const plan = detectPlanKind(combined);
        const erGap = plan === 'regular' ? REGULAR_ER_GAP_BY_CATEGORY[category] : 0;
        const annualExtraFeeInr = plan === 'regular' ? Math.round(currentValue * (erGap / 100)) : 0;

        schemes.push({
            id: `cdsl-${startIndex + schemes.length + 1}`,
            folio: currentDematAccount,
            fundName: cleanName,
            isin,
            plan,
            category,
            closingUnits: Math.round(units * 1000) / 1000,
            currentNav: Math.round(currentNav * 100) / 100,
            investedCost: Math.round(investedCost),
            currentValue: Math.round(currentValue),
            xirrPct: null,
            hasPurchaseDates: false,
            sourceBroker: 'cas',
            regularErGapPct: erGap,
            annualExtraFeeInr,
            horizonExtraFeeInr: computeCompoundedFeeDrag(currentValue, erGap, 10, 11),
            lots: [],
            transactions: [],
        });
    }

    return schemes;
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
        return computeCompoundedFeeDrag(corpusInr, erGapPct, years, grossReturnPct);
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
                    errorMessage: 'No mutual fund folios were detected in this PDF. Try a detailed CAMS/KFintech/CDSL e-CAS statement or drop a Zerodha Coin / Groww CSV/XLSX below.',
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
                        errorMessage: 'Incorrect PDF password. CDSL/NSDL e-CAS usually uses your PAN in CAPITALS (check your email if PAN+DOB); CAMS/KFintech/MFCentral CAS uses the password set during download.',
                    };
                }
                return {
                    status: 'needs_password',
                    schemes: [],
                    pageCount: 0,
                    errorMessage: 'This CAS PDF is password-protected. CDSL/NSDL e-CAS usually uses PAN in CAPITALS (or PAN+DOB); CAMS/MFCentral uses your download password.',
                };
            }

            return {
                status: 'error',
                schemes: [],
                pageCount: 0,
                errorMessage: errObj?.message || 'Could not read PDF file. Make sure it is a valid CAMS, KFintech, or CDSL CAS PDF.',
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
        const parsedIsins = new Set<string>();
        blocks.forEach((b, idx) => {
            const parsed = finalizeScheme(b, idx, asOfDateIso);
            if (parsed) {
                finalized.push(parsed);
                if (parsed.isin) parsedIsins.add(parsed.isin.toUpperCase());
            }
        });

        // Pick up any CDSL / NSDL Demat Mutual Fund holdings (INF...) not already covered by CAMS/KFintech SoA blocks
        const cdslSchemes = extractCdslDematSchemes(lines, parsedIsins, finalized.length);
        return [...finalized, ...cdslSchemes];
    }

    public static parseCsvHoldings(
        rawText: string,
        asOfDateIso: string = new Date().toISOString().slice(0, 10)
    ): ParsedFundScheme[] {
        return BrokerReportParser.parseBrokerCsvText(rawText, { asOfDateIso }).schemes;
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
                hasPurchaseDates: true,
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
                purchaseDate: eighteenMonthsAgo,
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
                tenYearFeeImpactInr += CasParserEngine.computeCompoundedFeeDrag(s.currentValue, s.regularErGapPct, 10, 11);
                twentyYearFeeImpactInr += CasParserEngine.computeCompoundedFeeDrag(s.currentValue, s.regularErGapPct, 20, 11);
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
}
