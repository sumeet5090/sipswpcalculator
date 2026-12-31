import { loadExcelJS } from '../../helpers/ExcelWorkbookDesigner.ts';
import type { ParsedFundScheme } from '../CheckupTypes.ts';
import type { BrokerParseResult, ParseTabularOptions } from '../BrokerReportParser.ts';

export function isLegacyBinaryXlsFile(fileName: string): boolean {
    return /\.xls$/i.test(fileName.trim());
}

/**
 * Strict RFC-4180 CSV/TSV parser supporting quoted commas, escaped quotes (""), BOM, and multiline strings.
 */
export function parseCsvMatrix(rawText: string): string[][] {
    const text = rawText.replace(/^\uFEFF/, '');
    if (!text.trim()) return [];

    const firstLineEnd = text.search(/\r?\n/);
    const firstLine = firstLineEnd === -1 ? text : text.slice(0, firstLineEnd);
    const delimiter = firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',';

    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];

        if (inQuotes) {
            if (ch === '"') {
                if (text[i + 1] === '"') {
                    cell += '"';
                    i++;
                } else {
                    inQuotes = false;
                }
            } else {
                cell += ch;
            }
            continue;
        }

        if (ch === '"') {
            inQuotes = true;
        } else if (ch === delimiter) {
            row.push(cell.trim());
            cell = '';
        } else if (ch === '\r') {
            if (text[i + 1] === '\n') {
                i++;
            }
            row.push(cell.trim());
            if (row.some((c) => c !== '')) rows.push(row);
            row = [];
            cell = '';
        } else if (ch === '\n') {
            row.push(cell.trim());
            if (row.some((c) => c !== '')) rows.push(row);
            row = [];
            cell = '';
        } else {
            cell += ch;
        }
    }

    if (cell.length > 0 || row.length > 0) {
        row.push(cell.trim());
        if (row.some((c) => c !== '')) rows.push(row);
    }

    return rows;
}

function unwrapExcelCellValue(rawVal: unknown): string {
    if (rawVal === null || rawVal === undefined) return '';
    if (rawVal instanceof Date) {
        return Number.isNaN(rawVal.getTime()) ? '' : rawVal.toISOString().slice(0, 10);
    }
    if (typeof rawVal === 'string' || typeof rawVal === 'number' || typeof rawVal === 'boolean') {
        return String(rawVal).trim();
    }
    if (typeof rawVal === 'object') {
        const obj = rawVal as Record<string, unknown>;
        if ('result' in obj && obj.result !== undefined) {
            return unwrapExcelCellValue(obj.result);
        }
        if (Array.isArray(obj.richText)) {
            return obj.richText
                .map((part) => (part && typeof part === 'object' && 'text' in part ? String((part as { text?: unknown }).text ?? '') : ''))
                .join('')
                .trim();
        }
        if ('text' in obj && typeof obj.text === 'string') {
            return obj.text.trim();
        }
    }
    return '';
}

function scoreWorksheetName(sheetName: string): number {
    const lower = sheetName.toLowerCase();
    let score = 0;
    if (/mutual\s*fund|\bmf\b/.test(lower)) score += 100;
    if (/holding|portfolio/.test(lower)) score += 40;
    if (/tradebook|transactions?/.test(lower)) score += 30;
    if (/capital\s*gain|realis|realiz/.test(lower)) score += 20;
    if (/\b(equity|equities|stock|stocks|fno|f&o|commodity|currency|summary|overview)\b/.test(lower)
        && !/mutual|mf|hybrid/.test(lower)) {
        score -= 100;
    }
    return score;
}

export async function readBrokerXlsxBuffer(
    buffer: ArrayBuffer,
    options: ParseTabularOptions,
    parseRows: (rows: ReadonlyArray<ReadonlyArray<string>>, opts: ParseTabularOptions) => BrokerParseResult
): Promise<BrokerParseResult> {
    const ExcelJSRef = await loadExcelJS();
    const workbook = new ExcelJSRef.Workbook();
    await workbook.xlsx.load(buffer);

    const rankedSheets = workbook.worksheets
        .map((ws) => ({ ws, score: scoreWorksheetName(ws.name) }))
        .sort((a, b) => b.score - a.score);

    const mfHoldingsSchemes: ParsedFundScheme[] = [];
    let totalSkippedNonMf = 0;
    const usedSheets: string[] = [];
    let detectedDialect = '';
    let hasAnyDates = false;
    let firstCapitalGainsResult: BrokerParseResult | null = null;
    let firstTradebookResult: BrokerParseResult | null = null;

    for (const entry of rankedSheets) {
        const rows: string[][] = [];
        entry.ws.eachRow({ includeEmpty: false }, (row) => {
            const rawVals = Array.isArray(row.values) ? row.values : [];
            const dense: string[] = [];
            for (let c = 1; c < rawVals.length; c++) {
                dense.push(unwrapExcelCellValue(rawVals[c]));
            }
            if (dense.some((v) => v !== '')) {
                rows.push(dense);
            }
        });

        if (rows.length < 2) continue;

        const parsed = parseRows(rows, options);
        if (parsed.kind === 'capital_gains_only') {
            if (!firstCapitalGainsResult) {
                firstCapitalGainsResult = { ...parsed, sheetUsed: entry.ws.name };
            }
            continue;
        }

        if (parsed.kind === 'tradebook' && parsed.schemes.length > 0) {
            if (!firstTradebookResult) {
                firstTradebookResult = { ...parsed, sheetUsed: entry.ws.name };
            }
            continue;
        }

        if (parsed.kind === 'holdings' && parsed.schemes.length > 0) {
            mfHoldingsSchemes.push(...parsed.schemes);
            totalSkippedNonMf += parsed.skippedNonMfCount;
            usedSheets.push(entry.ws.name);
            if (!detectedDialect) detectedDialect = parsed.detectedDialect;
            if (parsed.hasPurchaseDates) hasAnyDates = true;
        } else if (parsed.skippedNonMfCount > 0) {
            totalSkippedNonMf += parsed.skippedNonMfCount;
        }
    }

    if (mfHoldingsSchemes.length > 0) {
        return {
            kind: 'holdings',
            detectedDialect: detectedDialect || 'Broker Excel Holdings',
            schemes: mfHoldingsSchemes,
            skippedNonMfCount: totalSkippedNonMf,
            hasPurchaseDates: hasAnyDates,
            sheetUsed: usedSheets.join(', '),
        };
    }

    if (firstTradebookResult) {
        return {
            ...firstTradebookResult,
            skippedNonMfCount: firstTradebookResult.skippedNonMfCount + totalSkippedNonMf,
        };
    }

    if (firstCapitalGainsResult) {
        return firstCapitalGainsResult;
    }

    return {
        kind: 'empty',
        detectedDialect: 'Unrecognised Excel Workbook',
        schemes: [],
        skippedNonMfCount: totalSkippedNonMf,
        hasPurchaseDates: false,
        errorMessage: 'Could not find Mutual Fund holdings columns across the sheets in this .xlsx workbook. Export Mutual Fund Holdings as .xlsx or .csv, or load a CAS PDF.',
    };
}
