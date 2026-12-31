import type {
    AssetCategory,
    BrokerSource,
    CasTransaction,
    ParsedFundScheme,
    PlanKind,
} from './CheckupTypes.ts';
import {
    REGULAR_ER_GAP_BY_CATEGORY,
    buildFifoLotsForScheme,
    computeCompoundedFeeDrag,
    detectAssetCategory,
    detectPlanKind,
    normalizeSchemeMatchKey,
    parseIndianCasDate,
    parseIndianNumberToken,
} from './CasParserHelpers.ts';
import { XirrEngine } from './XirrEngine.ts';
import {
    isLegacyBinaryXlsFile,
    parseCsvMatrix,
    readBrokerXlsxBuffer,
} from './broker/BrokerCsvXlsxReader.ts';
import {
    mergeTradebookIntoHoldings,
    type TradebookMergeSummary,
} from './broker/BrokerTradebookMerger.ts';

export type { TradebookMergeSummary };

export type BrokerParseKind =
    | 'holdings'
    | 'tradebook'
    | 'capital_gains_only'
    | 'legacy_xls'
    | 'empty';

export interface CapitalGainsSummary {
    rowCount: number;
    ltcgInr: number;
    stcgInr: number;
    totalRealisedGainInr: number;
}

export interface BrokerParseResult {
    kind: BrokerParseKind;
    detectedDialect: string;
    schemes: ParsedFundScheme[];
    skippedNonMfCount: number;
    hasPurchaseDates: boolean;
    sheetUsed?: string;
    capitalGainsSummary?: CapitalGainsSummary;
    errorMessage?: string;
}

export interface ParseTabularOptions {
    brokerSource?: BrokerSource;
    asOfDateIso?: string;
}

function normalizeHeader(cell: string): string {
    return cell
        .trim()
        .toLowerCase()
        .replace(/[_./-]+/g, ' ')
        .replace(/[()]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function findColumnIndex(headers: ReadonlyArray<string>, aliases: ReadonlyArray<string>): number {
    for (const alias of aliases) {
        const exact = headers.indexOf(alias);
        if (exact !== -1) return exact;
    }
    for (const alias of aliases) {
        const partial = headers.findIndex((h) => h.includes(alias));
        if (partial !== -1) return partial;
    }
    return -1;
}

function isLikelyMutualFundName(name: string, qty: number | null): boolean {
    const clean = name.trim();
    if (!clean) return false;
    if (/\b(fund|mutual|mf|direct|regular|growth|idcw|dividend|flexi|mid\s*cap|small\s*cap|large\s*cap|multi\s*cap|elss|tax\s*saver|liquid|overnight|arbitrage|gilt|hybrid|balanced|advantage|nifty|sensex|index|bluechip|focused|contra|value|equity\s*savings|banking\s*&\s*psu|corporate\s*bond|short\s*duration|debt|ultra\s*short|low\s*duration|quant|parag|ppfas|mirae|hdfc|icici|sbi|axis|kotak|nippon|uti|dsp|tata|franklin|motilal|edelweiss|canara|bandhan|invesco|sundaram|baroda|pgim|hsbc|whiteoak|navi|360\s*one)\b/i.test(clean)) {
        return true;
    }
    if (qty !== null && Number.isFinite(qty) && Math.abs(qty - Math.round(qty)) > 0.0005 && clean.includes(' ')) {
        return true;
    }
    return false;
}

function buildSchemeRecord(params: {
    id: string;
    folio: string;
    fundName: string;
    isin: string;
    plan: PlanKind;
    category: AssetCategory;
    closingUnits: number;
    currentNav: number;
    investedCost: number;
    currentValue: number;
    purchaseDate: string | null;
    sourceBroker: BrokerSource;
    asOfDateIso: string;
}): ParsedFundScheme {
    const erGap = params.plan === 'regular' ? REGULAR_ER_GAP_BY_CATEGORY[params.category] : 0;
    const annualExtraFeeInr = params.plan === 'regular' ? Math.round(params.currentValue * (erGap / 100)) : 0;
    const horizonExtraFeeInr = computeCompoundedFeeDrag(params.currentValue, erGap, 10, 11);

    const units = params.closingUnits > 0
        ? Math.round(params.closingUnits * 1000) / 1000
        : Math.round((params.currentValue / Math.max(1, params.currentNav)) * 1000) / 1000;
    const nav = params.currentNav > 0
        ? Math.round(params.currentNav * 100) / 100
        : (units > 0 ? Math.round((params.currentValue / units) * 100) / 100 : 100);

    if (!params.purchaseDate) {
        return {
            id: params.id,
            folio: params.folio,
            fundName: params.fundName,
            isin: params.isin,
            plan: params.plan,
            category: params.category,
            closingUnits: units,
            currentNav: nav,
            investedCost: Math.round(params.investedCost),
            currentValue: Math.round(params.currentValue),
            xirrPct: null,
            hasPurchaseDates: false,
            sourceBroker: params.sourceBroker,
            regularErGapPct: erGap,
            annualExtraFeeInr,
            horizonExtraFeeInr,
            lots: [],
            transactions: [],
        };
    }

    const buyNav = units > 0
        ? Math.round((params.investedCost / units) * 100) / 100
        : Math.round((nav * (params.investedCost / Math.max(1, params.currentValue))) * 100) / 100;
    const tx: CasTransaction = {
        date: params.purchaseDate,
        description: 'Holding Entry',
        amountInr: -Math.abs(Math.round(params.investedCost)),
        units,
        nav: buyNav,
        type: 'buy',
    };
    const asOfMs = new Date(params.asOfDateIso).getTime();
    const holdingDays = Math.max(1, Math.floor((asOfMs - new Date(params.purchaseDate).getTime()) / 86400000));
    const isLongTerm = params.category !== 'debt' && holdingDays > 365;

    return {
        id: params.id,
        folio: params.folio,
        fundName: params.fundName,
        isin: params.isin,
        plan: params.plan,
        category: params.category,
        closingUnits: units,
        currentNav: nav,
        investedCost: Math.round(params.investedCost),
        currentValue: Math.round(params.currentValue),
        xirrPct: XirrEngine.calculateForScheme([tx], params.currentValue, params.asOfDateIso),
        hasPurchaseDates: true,
        sourceBroker: params.sourceBroker,
        regularErGapPct: erGap,
        annualExtraFeeInr,
        horizonExtraFeeInr,
        lots: [{
            id: `${params.id}-lot-1`,
            fundName: params.fundName,
            folio: params.folio,
            category: params.category,
            purchaseDate: params.purchaseDate,
            units,
            buyNav,
            currentNav: nav,
            costValue: Math.round(params.investedCost),
            currentValue: Math.round(params.currentValue),
            gainInr: Math.round(params.currentValue - params.investedCost),
            holdingDays,
            isLongTerm,
            taxCategory: isLongTerm ? 'ltcg' : 'stcg',
        }],
        transactions: [tx],
    };
}

function findHeaderRowIndex(rows: ReadonlyArray<ReadonlyArray<string>>): number {
    const limit = Math.min(35, rows.length);
    for (let i = 0; i < limit; i++) {
        const normalized = rows[i].map(normalizeHeader);
        const nonEmptyCount = normalized.filter(Boolean).length;
        if (nonEmptyCount < 3) continue;

        const hasNameCol = normalized.some((h) =>
            h.includes('fund')
            || h.includes('scheme')
            || h.includes('instrument')
            || h === 'symbol'
            || h.includes('scrip')
            || h.includes('security')
        );
        const hasFinanceCol = normalized.some((h) =>
            h.includes('qty')
            || h.includes('quantity')
            || h.includes('units')
            || h.includes('invested')
            || h.includes('current val')
            || h.includes('cur val')
            || h.includes('market val')
            || h.includes('avg cost')
            || h.includes('average price')
            || h.includes('trade date')
            || h.includes('sell date')
            || h.includes('redemption')
            || h.includes('ltcg')
            || h.includes('stcg')
            || h.includes('realised')
            || h.includes('realized')
            || h.includes('buy value')
        );
        if (hasNameCol && hasFinanceCol) {
            return i;
        }
    }
    return -1;
}

export class BrokerReportParser {
    public static isLegacyBinaryXlsFile(fileName: string): boolean {
        return isLegacyBinaryXlsFile(fileName);
    }

    public static parseCsvMatrix(rawText: string): string[][] {
        return parseCsvMatrix(rawText);
    }

    public static async readXlsxBuffer(
        buffer: ArrayBuffer,
        options: ParseTabularOptions = {}
    ): Promise<BrokerParseResult> {
        return readBrokerXlsxBuffer(buffer, options, BrokerReportParser.parseBrokerRows);
    }

    public static parseBrokerCsvText(
        rawText: string,
        options: ParseTabularOptions = {}
    ): BrokerParseResult {
        const rows = BrokerReportParser.parseCsvMatrix(rawText);
        return BrokerReportParser.parseBrokerRows(rows, options);
    }

    public static parseBrokerRows(
        rows: ReadonlyArray<ReadonlyArray<string>>,
        options: ParseTabularOptions = {}
    ): BrokerParseResult {
        if (rows.length === 0) {
            return {
                kind: 'empty',
                detectedDialect: 'Empty CSV',
                schemes: [],
                skippedNonMfCount: 0,
                hasPurchaseDates: false,
            };
        }

        const asOfDateIso = options.asOfDateIso || new Date().toISOString().slice(0, 10);
        const brokerSource: BrokerSource = options.brokerSource || 'cas';
        const headerIdx = findHeaderRowIndex(rows);

        if (headerIdx !== -1) {
            const headers = rows[headerIdx].map(normalizeHeader);
            const dataRows = rows.slice(headerIdx + 1);

            const hasTradeCols = findColumnIndex(headers, ['trade date', 'order execution time', 'execution date']) !== -1
                && findColumnIndex(headers, ['trade type', 'transaction type', 'buy sell']) !== -1
                && findColumnIndex(headers, ['quantity', 'qty', 'units']) !== -1
                && findColumnIndex(headers, ['price', 'nav', 'rate']) !== -1;

            if (hasTradeCols) {
                return BrokerReportParser.parseTradebookRows(headers, dataRows, brokerSource, asOfDateIso);
            }

            const hasSellOrGainCols = findColumnIndex(headers, [
                'sell date',
                'redemption date',
                'date of sale',
                'exit date',
                'realised gain',
                'realized gain',
                'realised profit',
                'short term capital gain',
                'long term capital gain',
                'stcg',
                'ltcg',
            ]) !== -1;
            const hasLiveHoldingCols = findColumnIndex(headers, [
                'cur val',
                'current value',
                'market value',
                'closing value',
                'ltp',
            ]) !== -1;

            if (hasSellOrGainCols && !hasLiveHoldingCols) {
                return BrokerReportParser.parseCapitalGainsReportRows(headers, dataRows);
            }

            return BrokerReportParser.parseHeaderHoldingsRows(headers, dataRows, brokerSource, asOfDateIso);
        }

        // Legacy fallback for headerless 4-6 col pasted CSV rows: Fund, Plan, [Category], Invested, Current, [Date]
        const positionalSchemes = BrokerReportParser.parsePositionalCsvRows(rows, brokerSource, asOfDateIso);
        return {
            kind: positionalSchemes.length > 0 ? 'holdings' : 'empty',
            detectedDialect: 'Quick CSV',
            schemes: positionalSchemes,
            skippedNonMfCount: 0,
            hasPurchaseDates: positionalSchemes.some((s) => s.hasPurchaseDates === true),
        };
    }

    private static parseCapitalGainsReportRows(
        headers: ReadonlyArray<string>,
        dataRows: ReadonlyArray<ReadonlyArray<string>>
    ): BrokerParseResult {
        const nameIdx = findColumnIndex(headers, ['scheme name', 'fund name', 'instrument', 'symbol']);
        const ltcgIdx = findColumnIndex(headers, ['long term capital gain', 'long term gain', 'ltcg']);
        const stcgIdx = findColumnIndex(headers, ['short term capital gain', 'short term gain', 'stcg']);
        const realisedIdx = findColumnIndex(headers, ['realised gain', 'realized gain', 'realised profit', 'gain loss', 'profit loss', 'p l']);
        const gainTypeIdx = findColumnIndex(headers, ['gain type', 'tax category', 'term', 'holding period type']);

        let rowCount = 0;
        let ltcgInr = 0;
        let stcgInr = 0;
        let totalRealisedGainInr = 0;

        for (const r of dataRows) {
            const label = nameIdx !== -1 ? (r[nameIdx] || '').trim() : '';
            if (!label || /^(total|grand total|summary)\b/i.test(label)) continue;

            const ltcg = ltcgIdx !== -1 ? parseIndianNumberToken(r[ltcgIdx] || '') : Number.NaN;
            const stcg = stcgIdx !== -1 ? parseIndianNumberToken(r[stcgIdx] || '') : Number.NaN;
            const genGain = realisedIdx !== -1 ? parseIndianNumberToken(r[realisedIdx] || '') : Number.NaN;

            if (!Number.isFinite(ltcg) && !Number.isFinite(stcg) && !Number.isFinite(genGain)) continue;

            rowCount++;
            if (Number.isFinite(ltcg) || Number.isFinite(stcg)) {
                const l = Number.isFinite(ltcg) ? ltcg : 0;
                const s = Number.isFinite(stcg) ? stcg : 0;
                ltcgInr += l;
                stcgInr += s;
                totalRealisedGainInr += l + s;
            } else if (Number.isFinite(genGain)) {
                totalRealisedGainInr += genGain;
                const typeHint = gainTypeIdx !== -1 ? (r[gainTypeIdx] || '').toLowerCase() : '';
                if (typeHint.includes('long') || typeHint.includes('ltcg')) {
                    ltcgInr += genGain;
                } else {
                    stcgInr += genGain;
                }
            }
        }

        return {
            kind: rowCount > 0 ? 'capital_gains_only' : 'empty',
            detectedDialect: 'Groww / Broker Capital Gains Report (Realised Redemptions)',
            schemes: [],
            skippedNonMfCount: 0,
            hasPurchaseDates: true,
            capitalGainsSummary: {
                rowCount,
                ltcgInr: Math.round(ltcgInr),
                stcgInr: Math.round(stcgInr),
                totalRealisedGainInr: Math.round(totalRealisedGainInr),
            },
        };
    }

    private static parseTradebookRows(
        headers: ReadonlyArray<string>,
        dataRows: ReadonlyArray<ReadonlyArray<string>>,
        brokerSource: BrokerSource,
        asOfDateIso: string
    ): BrokerParseResult {
        const nameIdx = findColumnIndex(headers, ['symbol', 'instrument', 'scheme name', 'fund name', 'scrip']);
        const isinIdx = findColumnIndex(headers, ['isin']);
        const segmentIdx = findColumnIndex(headers, ['segment']);
        const dateIdx = findColumnIndex(headers, ['trade date', 'execution date', 'order execution time', 'date']);
        const typeIdx = findColumnIndex(headers, ['trade type', 'transaction type', 'buy sell', 'type']);
        const qtyIdx = findColumnIndex(headers, ['quantity', 'qty', 'units']);
        const priceIdx = findColumnIndex(headers, ['price', 'nav', 'rate']);

        if (nameIdx === -1 || dateIdx === -1 || typeIdx === -1 || qtyIdx === -1 || priceIdx === -1) {
            return {
                kind: 'empty',
                detectedDialect: 'Unrecognised Tradebook',
                schemes: [],
                skippedNonMfCount: 0,
                hasPurchaseDates: false,
            };
        }

        interface GroupedTrades {
            fundName: string;
            isin: string;
            txs: CasTransaction[];
            lastPrice: number;
        }

        const groups = new Map<string, GroupedTrades>();
        let skippedNonMfCount = 0;

        for (const r of dataRows) {
            const fundName = (r[nameIdx] || '').trim();
            if (!fundName || /^(total|grand total)\b/i.test(fundName)) continue;

            const isin = isinIdx !== -1 ? (r[isinIdx] || '').trim().toUpperCase() : '';
            const segment = segmentIdx !== -1 ? (r[segmentIdx] || '').trim().toUpperCase() : '';

            if (isin && !isin.startsWith('INF')) {
                skippedNonMfCount++;
                continue;
            }
            if (segment && segment !== 'MF' && !segment.includes('MUTUAL')) {
                skippedNonMfCount++;
                continue;
            }

            const isoDate = parseIndianCasDate(r[dateIdx] || '');
            const rawType = (r[typeIdx] || '').trim().toLowerCase();
            const qty = Math.abs(parseIndianNumberToken(r[qtyIdx] || ''));
            const price = Math.abs(parseIndianNumberToken(r[priceIdx] || ''));

            if (!isoDate || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
                continue;
            }

            const isSell = /\b(sell|redeem|redemption|switch\s*out)\b/i.test(rawType);
            const key = isin || normalizeSchemeMatchKey(fundName);
            const existing = groups.get(key) ?? {
                fundName,
                isin,
                txs: [],
                lastPrice: price,
            };

            const amount = Math.round(qty * price * 100) / 100;
            existing.txs.push({
                date: isoDate,
                description: isSell ? 'Redemption (Tradebook)' : 'Purchase (Tradebook)',
                amountInr: isSell ? amount : -amount,
                units: isSell ? -qty : qty,
                nav: price,
                type: isSell ? 'sell' : 'buy',
            });
            existing.lastPrice = price;
            groups.set(key, existing);
        }

        const defaultPlan: PlanKind = brokerSource === 'coin' || brokerSource === 'groww' ? 'direct' : 'regular';
        const schemes: ParsedFundScheme[] = [];
        let idx = 0;

        groups.forEach((g) => {
            idx++;
            const schemeId = `tb-${idx}`;
            const category = detectAssetCategory(g.fundName);
            const plan = detectPlanKind(g.fundName, defaultPlan);
            const lots = buildFifoLotsForScheme(
                schemeId,
                g.fundName,
                'Coin Demat (Tradebook)',
                category,
                g.txs,
                g.lastPrice,
                asOfDateIso
            );
            const closingUnits = lots.reduce((sum, l) => sum + l.units, 0);
            if (closingUnits <= 0.001) return;

            const investedCost = lots.reduce((sum, l) => sum + l.costValue, 0);
            const currentValue = Math.round(closingUnits * g.lastPrice);
            const erGap = plan === 'regular' ? REGULAR_ER_GAP_BY_CATEGORY[category] : 0;

            schemes.push({
                id: schemeId,
                folio: 'Coin Demat (Tradebook)',
                fundName: g.fundName,
                isin: g.isin,
                plan,
                category,
                closingUnits: Math.round(closingUnits * 1000) / 1000,
                currentNav: Math.round(g.lastPrice * 100) / 100,
                investedCost: Math.round(investedCost),
                currentValue,
                xirrPct: XirrEngine.calculateForScheme(g.txs, currentValue, asOfDateIso),
                hasPurchaseDates: true,
                sourceBroker: brokerSource,
                regularErGapPct: erGap,
                annualExtraFeeInr: plan === 'regular' ? Math.round(currentValue * (erGap / 100)) : 0,
                horizonExtraFeeInr: computeCompoundedFeeDrag(currentValue, erGap, 10, 11),
                lots,
                transactions: [...g.txs].sort((a, b) => a.date.localeCompare(b.date)),
            });
        });

        return {
            kind: schemes.length > 0 ? 'tradebook' : 'empty',
            detectedDialect: 'Zerodha Console Tradebook',
            schemes,
            skippedNonMfCount,
            hasPurchaseDates: schemes.length > 0,
        };
    }

    private static parseHeaderHoldingsRows(
        headers: ReadonlyArray<string>,
        dataRows: ReadonlyArray<ReadonlyArray<string>>,
        brokerSource: BrokerSource,
        asOfDateIso: string
    ): BrokerParseResult {
        const nameIdx = findColumnIndex(headers, ['scheme name', 'fund name', 'instrument', 'symbol', 'scheme', 'fund']);
        const isinIdx = findColumnIndex(headers, ['isin']);
        const segmentIdx = findColumnIndex(headers, ['segment']);
        const folioIdx = findColumnIndex(headers, ['folio no', 'folio number', 'folio']);
        const planIdx = findColumnIndex(headers, ['plan', 'plan type', 'option']);
        const catIdx = findColumnIndex(headers, ['sub category', 'category', 'asset class']);
        const qtyIdx = findColumnIndex(headers, ['qty', 'quantity available', 'quantity', 'units', 'closing units']);
        const avgCostIdx = findColumnIndex(headers, ['avg cost', 'average price', 'avg price', 'buy avg', 'cost price']);
        const ltpIdx = findColumnIndex(headers, ['ltp', 'nav', 'current nav', 'previous closing price', 'closing price']);
        const investedIdx = findColumnIndex(headers, ['invested value', 'invested amount', 'invested', 'cost value', 'buy value', 'total cost', 'amount invested']);
        const currentValIdx = findColumnIndex(headers, ['cur val', 'current value', 'market value', 'present value', 'valuation']);
        const dateIdx = findColumnIndex(headers, ['purchase date', 'buy date', 'investment date', 'date']);

        if (nameIdx === -1) {
            return {
                kind: 'empty',
                detectedDialect: 'Unrecognised CSV',
                schemes: [],
                skippedNonMfCount: 0,
                hasPurchaseDates: false,
            };
        }

        const isConsoleFormat = headers.includes('instrument')
            || (headers.some((h) => h.includes('avg cost')) && headers.includes('ltp'))
            || (headers.some((h) => h.includes('quantity available')));
        const isGrowwFormat = headers.some((h) => h.includes('scheme name'))
            || headers.some((h) => h.includes('invested value'))
            || headers.some((h) => h.includes('sub category'));

        const effectiveDefaultPlan: PlanKind =
            brokerSource === 'coin' || brokerSource === 'groww' || isConsoleFormat || isGrowwFormat
                ? 'direct'
                : 'regular';

        const schemes: ParsedFundScheme[] = [];
        let skippedNonMfCount = 0;

        for (const r of dataRows) {
            const fundName = (r[nameIdx] || '').trim();
            if (!fundName || /^(total|grand total|summary|note:?)\b/i.test(fundName)) continue;

            const isin = isinIdx !== -1 ? (r[isinIdx] || '').trim().toUpperCase() : '';
            const segment = segmentIdx !== -1 ? (r[segmentIdx] || '').trim().toUpperCase() : '';

            if (isin && !isin.startsWith('INF')) {
                skippedNonMfCount++;
                continue;
            }
            if (segment && segment !== 'MF' && !segment.includes('MUTUAL')) {
                skippedNonMfCount++;
                continue;
            }

            const rawQty = qtyIdx !== -1 ? parseIndianNumberToken(r[qtyIdx] || '') : Number.NaN;
            if (!isin && !segment && (isConsoleFormat || brokerSource === 'coin')) {
                if (!isLikelyMutualFundName(fundName, Number.isFinite(rawQty) ? rawQty : null)) {
                    skippedNonMfCount++;
                    continue;
                }
            }

            const rawAvgCost = avgCostIdx !== -1 ? parseIndianNumberToken(r[avgCostIdx] || '') : Number.NaN;
            const rawLtp = ltpIdx !== -1 ? parseIndianNumberToken(r[ltpIdx] || '') : Number.NaN;
            const rawInvested = investedIdx !== -1 ? parseIndianNumberToken(r[investedIdx] || '') : Number.NaN;
            const rawCurrentVal = currentValIdx !== -1 ? parseIndianNumberToken(r[currentValIdx] || '') : Number.NaN;

            const qty = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 0;
            const currentValue = Number.isFinite(rawCurrentVal) && rawCurrentVal > 0
                ? Math.abs(rawCurrentVal)
                : (qty > 0 && Number.isFinite(rawLtp) && rawLtp > 0 ? qty * rawLtp : 0);

            if (currentValue <= 0) continue;

            const investedCost = Number.isFinite(rawInvested) && rawInvested > 0
                ? Math.abs(rawInvested)
                : (qty > 0 && Number.isFinite(rawAvgCost) && rawAvgCost > 0 ? qty * rawAvgCost : currentValue);

            const currentNav = Number.isFinite(rawLtp) && rawLtp > 0
                ? rawLtp
                : (qty > 0 ? currentValue / qty : 100);

            const planClue = `${planIdx !== -1 ? (r[planIdx] || '') : ''} ${fundName}`;
            const plan = detectPlanKind(planClue, effectiveDefaultPlan);

            const catClue = `${catIdx !== -1 ? (r[catIdx] || '') : ''} ${fundName}`;
            const category = detectAssetCategory(catClue);

            const folio = (folioIdx !== -1 ? (r[folioIdx] || '').trim() : '')
                || (isConsoleFormat || brokerSource === 'coin' ? 'Coin Demat' : `FOLIO-${schemes.length + 101}`);

            const purchaseDate = dateIdx !== -1 ? parseIndianCasDate(r[dateIdx] || '') : null;

            schemes.push(buildSchemeRecord({
                id: `broker-${schemes.length + 1}`,
                folio,
                fundName,
                isin,
                plan,
                category,
                closingUnits: qty,
                currentNav,
                investedCost,
                currentValue,
                purchaseDate,
                sourceBroker: brokerSource,
                asOfDateIso,
            }));
        }

        const detectedDialect = isConsoleFormat
            ? 'Zerodha Console Holdings'
            : (isGrowwFormat ? 'Groww Holdings Report' : 'Broker Holdings CSV');

        return {
            kind: schemes.length > 0 ? 'holdings' : 'empty',
            detectedDialect,
            schemes,
            skippedNonMfCount,
            hasPurchaseDates: schemes.some((s) => s.hasPurchaseDates === true),
        };
    }

    private static parsePositionalCsvRows(
        rows: ReadonlyArray<ReadonlyArray<string>>,
        brokerSource: BrokerSource,
        asOfDateIso: string
    ): ParsedFundScheme[] {
        const defaultPlan: PlanKind = brokerSource === 'coin' || brokerSource === 'groww' ? 'direct' : 'regular';
        const schemes: ParsedFundScheme[] = [];

        for (let i = 0; i < rows.length; i++) {
            const parts = rows[i];
            if (i === 0 && /fund\s*name|scheme/i.test(parts[0] || '')) continue;
            if (parts.length < 4) continue;

            const fundName = (parts[0] || '').trim() || `Fund ${schemes.length + 1}`;
            const planToken = (parts[1] || fundName).toLowerCase();
            const plan = detectPlanKind(`${planToken} ${fundName}`, defaultPlan);

            const categoryRaw = (parts[2] || '').toLowerCase();
            let offset = 0;
            let category: AssetCategory = detectAssetCategory(fundName);
            if (categoryRaw === 'equity' || categoryRaw === 'hybrid' || categoryRaw === 'debt') {
                category = categoryRaw;
            } else if (!Number.isNaN(parseIndianNumberToken(parts[2] || ''))) {
                offset = -1;
            }

            const investedCost = Math.abs(parseIndianNumberToken(parts[3 + offset] || '0'));
            const currentValue = Math.abs(parseIndianNumberToken(parts[4 + offset] || parts[3 + offset] || '0'));
            const rawDate = parts[5 + offset] || '';
            const purchaseDate = parseIndianCasDate(rawDate);

            if (Number.isFinite(investedCost) && Number.isFinite(currentValue) && currentValue > 0) {
                schemes.push(buildSchemeRecord({
                    id: `csv-${schemes.length + 1}`,
                    folio: `FOLIO-${schemes.length + 101}`,
                    fundName,
                    isin: '',
                    plan,
                    category,
                    closingUnits: 0,
                    currentNav: 100,
                    investedCost: Math.max(1, investedCost),
                    currentValue,
                    purchaseDate,
                    sourceBroker: brokerSource,
                    asOfDateIso,
                }));
            }
        }

        return schemes;
    }

    public static mergeTradebookIntoHoldings(
        holdings: ReadonlyArray<ParsedFundScheme>,
        tradebookSchemes: ReadonlyArray<ParsedFundScheme>,
        asOfDateIso: string = new Date().toISOString().slice(0, 10)
    ): TradebookMergeSummary {
        return mergeTradebookIntoHoldings(holdings, tradebookSchemes, asOfDateIso);
    }
}
