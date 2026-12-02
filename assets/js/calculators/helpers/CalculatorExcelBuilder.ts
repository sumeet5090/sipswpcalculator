import type ExcelJS from 'exceljs';
import type { InvestmentInputs, YearResult } from '../../types/index.ts';
import { CalculatorRegistry } from '../constants/CalculatorRegistry.ts';
import { ModeTableSchema } from '../constants/ModeTableSchema.ts';
import type { AdvisorProfile } from '../controllers/PdfExportController.ts';
import {
    EXCEL_COLORS,
    addDataBarFormatting,
    addDisclosureFooter,
    addExecutiveBrandHeader,
    addInteractiveGuideBanner,
    addKpiStrip,
    addSectionHeading,
    addSheetBanner,
    addStyledDataTable,
    addSummaryTableSection,
    colLetter,
    configureWorksheetPrintAndView,
    createBrandedWorkbook,
    loadExcelJS,
    readAdvisorProfile,
    resolveExcelTheme,
    type ExcelCellValue,
    type ExcelKpiCard,
    type ExcelSummaryRow,
    type ExcelTableColumn,
    type ExcelThemePalette,
} from './ExcelWorkbookDesigner.ts';

type ScheduleFieldKey =
    | 'year'
    | 'beginBalance'
    | 'sipMonthly'
    | 'annualContribution'
    | 'cumulativeInvested'
    | 'swpMonthly'
    | 'annualWithdrawal'
    | 'interest'
    | 'closingBalance'
    | 'postTax';

interface ActiveScheduleColumn {
    field: ScheduleFieldKey;
    column: ExcelTableColumn;
    letter: string;
}

const CORE_FORMULA_MODES = new Set([
    'combo',
    'sip',
    'swp',
    'stepup',
    'lumpsum',
    'target_corpus',
]);

const PCT_KEY_REGEX = /(rate|pct|percent|stepup|inflation|yield|roi|vpf|annuity_pct|slab)/i;
const INT_KEY_REGEX = /(year|tenure|age|month|frequency)/i;

/**
 * Builds a live, formula-driven 3-sheet ExcelJS financial workbench for any of the 19 calculator modes.
 * Sheet 1: Summary & Inputs (shaded editable cells + linked KPIs)
 * Sheet 2: Mode-Specific Yearly Schedule (live Excel formulas + data bars)
 * Sheet 3: What-If & Milestones (sensitivity matrix, goal SIP solver, milestone tracker)
 */
export async function buildCalculatorWorkbook(opts: {
    calcType: string;
    inputs: InvestmentInputs;
    payload: Record<string, string | number | boolean>;
    results: YearResult[];
    advisorProfile?: AdvisorProfile | null;
}) {
    const ExcelJSRef = await loadExcelJS();
    const { calcType, inputs, payload, results, advisorProfile } = opts;

    const sym = typeof payload.currency_symbol === 'string' && payload.currency_symbol.length > 0
        ? payload.currency_symbol
        : '₹';
    const currFmt = `${sym}#,##,##0`;
    const pctFmt = '0.00%';
    const schema = ModeTableSchema.get(calcType);
    const sheetName = schema.excel.sheetName.slice(0, 31);
    const theme = resolveExcelTheme(calcType);
    const shareTitle = CalculatorRegistry.getShareTitle(calcType);
    const generatedDate = new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });

    const wb = createBrandedWorkbook(
        ExcelJSRef,
        `${shareTitle} — Interactive Financial Model`,
        `${calcType.toUpperCase()} Live Financial Projection`
    );

    // ------------------------------------------------------------------
    // 1. Determine Active Schedule Columns (omit '—' and duplicates)
    // ------------------------------------------------------------------
    const fieldKeys: ScheduleFieldKey[] = [
        'year',
        'beginBalance',
        'sipMonthly',
        'annualContribution',
        'cumulativeInvested',
        'swpMonthly',
        'annualWithdrawal',
        'interest',
        'closingBalance',
        'postTax',
    ];

    const activeCols: ActiveScheduleColumn[] = [];
    const colLetterByField = new Map<ScheduleFieldKey, string>();

    schema.excel.headers.forEach((headerText, idx) => {
        if (!headerText || headerText.trim() === '—') return;
        const field = fieldKeys[idx];
        if (field === 'postTax' && headerText === schema.excel.headers[8]) {
            return;
        }
        const oneBasedIdx = activeCols.length + 1;
        const letter = colLetter(oneBasedIdx);
        colLetterByField.set(field, letter);
        activeCols.push({
            field,
            letter,
            column: {
                header: headerText,
                key: field,
                align: field === 'year' ? 'center' : 'right',
                numFmt: field === 'year' ? '0' : currFmt,
            },
        });
    });

    const hasWithdrawnData = schema.excel.summary.includeWithdrawnRow
        || results.some((r) => (r.annual_withdrawal ?? 0) > 0 || (r.cumulative_withdrawals ?? 0) > 0);

    const firstDataRow = 5;
    const lastDataRow = results.length > 0 ? 4 + results.length : 4;
    const ref = `'${sheetName}'`;

    // ------------------------------------------------------------------
    // 2. Sheet 1: Summary & Inputs (Interactive Control Panel)
    // ------------------------------------------------------------------
    const wsSummary = wb.addWorksheet('Summary & Inputs');
    configureWorksheetPrintAndView(wsSummary, {
        tabColorHex: theme.tabColor,
        freezeRow: 0,
        showGridLines: false,
        landscape: true,
    });
    wsSummary.getColumn(1).width = 36;
    wsSummary.getColumn(2).width = 22;
    wsSummary.getColumn(3).width = 24;
    wsSummary.getColumn(4).width = 30;

    addExecutiveBrandHeader(wb, wsSummary, {
        title: `${shareTitle} — Interactive Model`,
        subtitle: `${calcType.replace(/_/g, ' ').toUpperCase()} Projection & Live What-If Workbench`,
        metaLine: `Generated: ${generatedDate}  •  100% Browser-Computed  •  sipswpcalculator.com`,
        colCount: 4,
        theme,
        advisorProfile,
    });

    addInteractiveGuideBanner(
        wsSummary,
        'Interactive Model: Edit any shaded yellow cell below — schedules, KPI totals, and the What-If & Milestones tab recalculate automatically.',
        4,
        theme
    );

    const investedCol = colLetterByField.get('cumulativeInvested') ?? colLetterByField.get('beginBalance') ?? 'B';
    const gainsCol = colLetterByField.get('interest') ?? 'D';
    const withdrawnCol = colLetterByField.get('annualWithdrawal');
    const finalCol = colLetterByField.get('closingBalance') ?? 'E';
    const summarySchema = schema.excel.summary;

    const investedFormula = summarySchema.useLastRowInsteadOfSum
        ? `${ref}!${investedCol}${lastDataRow}`
        : `MAX(${ref}!${investedCol}${firstDataRow}:${investedCol}${lastDataRow})`;
    const gainsFormula = summarySchema.useLastRowInsteadOfSum
        ? `${ref}!${gainsCol}${lastDataRow}`
        : `SUM(${ref}!${gainsCol}${firstDataRow}:${gainsCol}${lastDataRow})`;
    const withdrawnFormula = withdrawnCol
        ? `SUM(${ref}!${withdrawnCol}${firstDataRow}:${withdrawnCol}${lastDataRow})`
        : '';
    const finalFormula = `${ref}!${finalCol}${lastDataRow}`;

    const lastResult = results[results.length - 1];
    const totalInvestedPreview = lastResult
        ? Math.round(summarySchema.useLastRowInsteadOfSum ? (lastResult.cumulative_invested ?? 0) : Math.max(...results.map((r) => r.cumulative_invested ?? 0)))
        : 0;
    const totalGainsPreview = lastResult
        ? Math.round(summarySchema.useLastRowInsteadOfSum ? (lastResult.interest ?? 0) : results.reduce((acc, r) => acc + (r.interest ?? 0), 0))
        : 0;
    const totalWithdrawnPreview = results.reduce((acc, r) => {
        const legacy = r as YearResult & { swp_annual_payout?: number };
        return acc + Math.round(r.annual_withdrawal ?? legacy.swp_annual_payout ?? 0);
    }, 0);
    const finalBalancePreview = lastResult ? Math.round(lastResult.combined_total ?? 0) : 0;

    if (results.length > 0) {
        const kpiCards: ExcelKpiCard[] = [
            {
                label: summarySchema.investedLabel,
                value: { formula: investedFormula, result: totalInvestedPreview },
                numFmt: currFmt,
                tone: 'slate',
                note: summarySchema.investedNote,
            },
            {
                label: summarySchema.gainsLabel,
                value: { formula: gainsFormula, result: totalGainsPreview },
                numFmt: currFmt,
                tone: 'emerald',
                note: summarySchema.gainsNote,
            },
        ];

        if (hasWithdrawnData && summarySchema.withdrawnLabel && withdrawnFormula) {
            kpiCards.push({
                label: summarySchema.withdrawnLabel,
                value: { formula: withdrawnFormula, result: totalWithdrawnPreview },
                numFmt: currFmt,
                tone: 'amber',
                note: summarySchema.withdrawnNote,
            });
        }

        kpiCards.push({
            label: summarySchema.finalLabel,
            value: { formula: finalFormula, result: finalBalancePreview },
            numFmt: currFmt,
            tone: theme.tone,
            note: summarySchema.finalNote,
        });

        addKpiStrip(wsSummary, kpiCards, 4);
    }

    // Active Calculator Parameters (recording exact Sheet 1 cell addresses)
    const isSpecialized = CalculatorRegistry.isSpecializedMode(calcType);
    const paramRows: ExcelSummaryRow[] = [];
    const paramKeys: string[] = [];
    let inflationParamIndex = -1;

    const pushParam = (key: string, row: ExcelSummaryRow) => {
        paramKeys.push(key);
        paramRows.push(row);
    };

    if (isSpecialized) {
        const skipKeys = new Set(['calculator_type', 'currency', 'currency_symbol', 'enable_swp', 'sip', 'stepup', 'lumpsum']);
        Object.entries(payload).forEach(([key, val]) => {
            if (skipKeys.has(key) || val === '' || val === undefined || val === null) return;
            const label = key
                .replace(/^(post_ret_|nps_|gratuity_|fd_|ppf_|emi_|cagr_|ci_|inflation_|epf_|tax_|it_)/, '')
                .replace(/_/g, ' ')
                .replace(/\b\w/g, (ch) => ch.toUpperCase());
            const numVal = Number(val);
            const lowerKey = key.toLowerCase();
            let storedVal: string | number = String(val);
            let numFmt: string | undefined;
            let editable = false;

            if (Number.isFinite(numVal)) {
                if (PCT_KEY_REGEX.test(lowerKey)) {
                    storedVal = numVal / 100;
                    numFmt = pctFmt;
                    editable = true;
                } else if (INT_KEY_REGEX.test(lowerKey)) {
                    storedVal = numVal;
                    numFmt = '0';
                    editable = lowerKey !== 'ci_frequency';
                } else {
                    storedVal = numVal;
                    numFmt = currFmt;
                    editable = true;
                }
            }
            if (lowerKey.includes('inflation')) {
                inflationParamIndex = paramRows.length;
            }
            pushParam(key, {
                label,
                value: storedVal,
                numFmt,
                note: editable ? 'Editable assumption' : '',
                editable,
            });
        });
    } else {
        const isPureSwp = calcType === 'swp';
        const isLumpsumOnly = calcType === 'lumpsum';

        if (!isPureSwp && !isLumpsumOnly) {
            pushParam('sip', { label: 'Monthly SIP', value: inputs.sip, numFmt: currFmt, note: 'Editable monthly investment', editable: true });
            pushParam('years', { label: 'Investment Tenure', value: inputs.years, numFmt: '0" yrs"', note: 'Accumulation horizon', editable: true });
            pushParam('rate', { label: 'Expected Annual Return', value: inputs.rate / 100, numFmt: pctFmt, note: 'Editable expected CAGR', editable: true });
            pushParam('stepup', { label: 'Annual Step-Up', value: inputs.stepup / 100, numFmt: pctFmt, note: 'Editable yearly SIP increase', editable: true });
        } else if (isLumpsumOnly) {
            pushParam('years', { label: 'Investment Tenure', value: inputs.years, numFmt: '0" yrs"', note: 'Compounding horizon', editable: true });
            pushParam('rate', { label: 'Expected Annual Return', value: inputs.rate / 100, numFmt: pctFmt, note: 'Editable expected CAGR', editable: true });
        }

        if (isLumpsumOnly || inputs.lumpsum > 0 || !isPureSwp) {
            pushParam('lumpsum', { label: 'Initial Lumpsum', value: inputs.lumpsum, numFmt: currFmt, note: 'Editable Day-1 seed capital', editable: true });
        }

        if (inputs.enable_swp) {
            if (isPureSwp || (inputs.corpus !== undefined && inputs.corpus > 0)) {
                pushParam('corpus', {
                    label: 'Starting SWP Corpus',
                    value: inputs.corpus && inputs.corpus > 0 ? inputs.corpus : inputs.lumpsum,
                    numFmt: currFmt,
                    note: 'Editable standalone SWP principal',
                    editable: true,
                });
            }
            pushParam('swp_withdrawal', { label: 'SWP Monthly Withdrawal', value: inputs.swp_withdrawal, numFmt: currFmt, note: 'Editable initial monthly payout', editable: true });
            pushParam('swp_years', { label: 'SWP Tenure', value: inputs.swp_years, numFmt: '0" yrs"', note: 'Withdrawal horizon', editable: true });
            pushParam('swp_rate', { label: 'SWP Annual Return', value: inputs.swp_rate / 100, numFmt: pctFmt, note: 'Editable retirement return', editable: true });
            pushParam('swp_stepup', { label: 'SWP Annual Step-Up', value: inputs.swp_stepup / 100, numFmt: pctFmt, note: 'Editable withdrawal escalation', editable: true });
        }

        pushParam('inflation', {
            label: 'Expected Inflation',
            value: inputs.inflation / 100,
            numFmt: pctFmt,
            note: 'Editable annual CPI assumption',
            editable: true,
        });
        inflationParamIndex = paramRows.length - 1;
    }

    const paramRowNumbers = addSummaryTableSection(wsSummary, {
        title: 'Active Calculator Parameters (Editable Inputs)',
        rightTag: `${calcType.replace(/_/g, ' ').toUpperCase()} INPUTS`,
        headers: ['Parameter', 'Value', 'Assumption Notes'],
        rows: paramRows,
        colCount: 4,
        theme,
    });

    const inputRef = new Map<string, string>();
    paramKeys.forEach((key, idx) => {
        const rowNum = paramRowNumbers[idx];
        if (rowNum) {
            inputRef.set(key, `'Summary & Inputs'!$B$${rowNum}`);
        }
    });

    const inflationRowNum = inflationParamIndex >= 0 ? (paramRowNumbers[inflationParamIndex] ?? 0) : 0;

    // Headline Projection Summary (Formula-linked to Sheet 2)
    if (results.length > 0) {
        const kpiSummaryRows: ExcelSummaryRow[] = [
            {
                label: summarySchema.investedLabel,
                value: { formula: investedFormula, result: totalInvestedPreview },
                numFmt: currFmt,
                note: summarySchema.investedNote,
            },
            {
                label: summarySchema.gainsLabel,
                value: { formula: gainsFormula, result: totalGainsPreview },
                numFmt: currFmt,
                note: summarySchema.gainsNote,
                highlight: 'positive',
            },
        ];

        if (hasWithdrawnData && summarySchema.withdrawnLabel && withdrawnFormula) {
            kpiSummaryRows.push({
                label: summarySchema.withdrawnLabel,
                value: { formula: withdrawnFormula, result: totalWithdrawnPreview },
                numFmt: currFmt,
                note: summarySchema.withdrawnNote,
                highlight: 'warning',
            });
        }

        kpiSummaryRows.push({
            label: summarySchema.finalLabel,
            value: { formula: finalFormula, result: finalBalancePreview },
            numFmt: currFmt,
            note: summarySchema.finalNote,
            highlight: 'total',
        });

        const kpiRowNumbers = addSummaryTableSection(wsSummary, {
            title: 'Headline Projection Summary',
            rightTag: `LINKED TO '${sheetName}'`,
            headers: ['Metric', 'Amount / Formula', 'Description'],
            rows: kpiSummaryRows,
            colCount: 4,
            theme,
        });

        const corpusRowNum = kpiRowNumbers[kpiRowNumbers.length - 1];
        const totalYears = results.length;
        if (inflationRowNum > 0 && summarySchema.allowInflationDiscount && corpusRowNum) {
            const inflationRate = Number(inputs.inflation ?? payload.inflation ?? 0);
            const realPreview = inflationRate > 0
                ? Math.round(finalBalancePreview / Math.pow(1 + inflationRate / 100, totalYears))
                : finalBalancePreview;
            addSummaryTableSection(wsSummary, {
                title: 'Purchasing Power Adjustment',
                rightTag: `${totalYears}-YEAR REAL VALUE`,
                headers: ['Inflation Metric', 'Real Value', 'Methodology'],
                rows: [
                    {
                        label: 'Inflation-Adjusted Real Value',
                        value: {
                            formula: `B${corpusRowNum}/POWER(1+B${inflationRowNum},${totalYears})`,
                            result: realPreview,
                        },
                        numFmt: currFmt,
                        note: `Today's purchasing power after ${totalYears} yrs of inflation`,
                        highlight: 'none',
                    },
                ],
                colCount: 4,
                theme,
            });
        }
    }

    const profile = readAdvisorProfile(advisorProfile);
    const disclaimerText = profile?.customDisclaimer?.trim()
        || 'Disclaimer: Mutual fund and financial projections are illustrative models based on user-entered assumptions and are not guaranteed returns or personalized investment advice.';
    addDisclosureFooter(
        wsSummary,
        [
            disclaimerText,
            `Generated privately (zero-upload) via sipswpcalculator.com  •  All schedules & KPIs recalculate live in Excel, Google Sheets, and LibreOffice.`,
        ],
        4
    );

    // ------------------------------------------------------------------
    // 3. Sheet 2: Mode-Specific Yearly Schedule (Live Formulas)
    // ------------------------------------------------------------------
    const wsSchedule = wb.addWorksheet(sheetName);
    addSheetBanner(wsSchedule, {
        title: `${shareTitle} — ${sheetName}`,
        subtitle: `Live Formula Model  •  ${results.length} ${results.length === 1 ? 'Period' : 'Periods'}  •  Currency: ${sym}`,
        colCount: activeCols.length,
        theme,
        advisorProfile,
    });

    const scheduleRows = buildLiveScheduleRows({
        calcType,
        inputs,
        payload,
        results,
        activeCols,
        colLetterByField,
        inputRef,
        firstDataRow,
    });

    const totalRow: ExcelCellValue[] | undefined = results.length > 0
        ? activeCols.map((col) => {
            if (col.field === 'year') return 'TOTAL';
            if (col.field === 'annualContribution' && !schema.excel.summary.useLastRowInsteadOfSum) {
                return { formula: `SUM(${col.letter}${firstDataRow}:${col.letter}${lastDataRow})` };
            }
            if (col.field === 'annualWithdrawal' && hasWithdrawnData) {
                return { formula: `SUM(${col.letter}${firstDataRow}:${col.letter}${lastDataRow})` };
            }
            if (col.field === 'interest') {
                return schema.excel.summary.useLastRowInsteadOfSum
                    ? { formula: `${col.letter}${lastDataRow}` }
                    : { formula: `SUM(${col.letter}${firstDataRow}:${col.letter}${lastDataRow})` };
            }
            if (col.field === 'closingBalance' || col.field === 'postTax') {
                return { formula: `${col.letter}${lastDataRow}` };
            }
            return '';
        })
        : undefined;

    addStyledDataTable(wsSchedule, {
        columns: activeCols.map((c) => c.column),
        rows: scheduleRows,
        totalRow,
        theme,
        freezeHeader: true,
        enableAutoFilter: true,
    });

    if (results.length > 1) {
        addDataBarFormatting(wsSchedule, `${finalCol}${firstDataRow}:${finalCol}${lastDataRow}`, 1);
    }

    // ------------------------------------------------------------------
    // 4. Sheet 3: What-If & Milestones Workbench (for interactive modes)
    // ------------------------------------------------------------------
    const hasWhatIfSheet =
        CORE_FORMULA_MODES.has(calcType)
        || calcType === 'emi'
        || calcType === 'compound_interest'
        || calcType === 'ppf'
        || calcType === 'fd'
        || calcType === 'cagr'
        || calcType === 'inflation';

    if (results.length > 0 && hasWhatIfSheet) {
        buildWhatIfAndMilestonesSheet({
            wb,
            calcType,
            inputs,
            payload,
            results,
            sheetName,
            firstDataRow,
            lastDataRow,
            finalCol,
            currFmt,
            pctFmt,
            theme,
            inputRef,
            advisorProfile,
        });
    }

    return wb;
}

/**
 * Generates live Excel formulas for Schedule rows when the mode has closed-form or monthly-FV parity,
 * and falls back cleanly to exact engine numbers + rollup/closing identities for statutory-rule modes.
 */
function buildLiveScheduleRows(opts: {
    calcType: string;
    inputs: InvestmentInputs;
    payload: Record<string, string | number | boolean>;
    results: YearResult[];
    activeCols: ActiveScheduleColumn[];
    colLetterByField: Map<ScheduleFieldKey, string>;
    inputRef: Map<string, string>;
    firstDataRow: number;
}): ExcelCellValue[][] {
    const { calcType, inputs, payload, results, activeCols, colLetterByField, inputRef, firstDataRow } = opts;

    const beginCol = colLetterByField.get('beginBalance') ?? 'B';
    const sipMoCol = colLetterByField.get('sipMonthly');
    const annContribCol = colLetterByField.get('annualContribution');
    const cumInvCol = colLetterByField.get('cumulativeInvested');
    const swpMoCol = colLetterByField.get('swpMonthly');
    const annWdCol = colLetterByField.get('annualWithdrawal');
    const closingCol = colLetterByField.get('closingBalance') ?? 'I';

    const isCore = CORE_FORMULA_MODES.has(calcType);

    return results.map((row, idx) => {
        const r = firstDataRow + idx;
        const legacyRow = row as YearResult & { swp_annual_payout?: number };
        const annualWithdrawalNum = row.annual_withdrawal ?? legacyRow.swp_annual_payout ?? 0;
        const postTaxNum = row.post_tax_total ?? row.combined_total;

        // ----------------------------------------------------------------
        // A. Core SIP / SWP / Combo / Step-Up / Lumpsum / Target Corpus
        // ----------------------------------------------------------------
        if (isCore && row.year > 0) {
            const isPureSwp = calcType === 'swp';
            const isLumpsum = calcType === 'lumpsum';
            const sipRef = inputRef.get('sip') ?? '0';
            const sipYearsRef = inputRef.get('years') ?? String(inputs.years);
            const rateRef = inputRef.get('rate') ?? String(inputs.rate / 100);
            const stepupRef = inputRef.get('stepup') ?? '0';
            const lumpsumRef = inputRef.get('lumpsum') ?? '0';
            const corpusRef = inputRef.get('corpus') ?? lumpsumRef;
            const swpWdRef = inputRef.get('swp_withdrawal') ?? '0';
            const swpRateRef = inputRef.get('swp_rate') ?? rateRef;
            const swpStepupRef = inputRef.get('swp_stepup') ?? '0';
            const initCapRef = isPureSwp ? corpusRef : lumpsumRef;

            const yearCell: ExcelCellValue = idx === 0 ? row.year : { formula: `A${r - 1}+1`, result: row.year };
            const beginCell: ExcelCellValue = idx === 0
                ? { formula: initCapRef, result: Math.round(row.begin_balance ?? 0) }
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };

            let sipMoCell: ExcelCellValue = 0;
            if (!isPureSwp && !isLumpsum) {
                const sipExpr = inputs.enable_swp
                    ? `IF(A${r}<=${sipYearsRef}, ROUND(${sipRef}*POWER(1+${stepupRef}, A${r}-1), 2), 0)`
                    : `ROUND(${sipRef}*POWER(1+${stepupRef}, A${r}-1), 2)`;
                sipMoCell = { formula: sipExpr, result: Math.round(row.sip_monthly ?? 0) };
            }

            const annContribCell: ExcelCellValue = sipMoCol
                ? { formula: `ROUND(${sipMoCol}${r}*12, 2)`, result: Math.round(row.annual_contribution ?? 0) }
                : Math.round(row.annual_contribution ?? 0);

            const cumInvCell: ExcelCellValue = annContribCol && cumInvCol
                ? idx === 0
                    ? { formula: `${initCapRef}+${annContribCol}${r}`, result: Math.round(row.cumulative_invested ?? 0) }
                    : { formula: `${cumInvCol}${r - 1}+${annContribCol}${r}`, result: Math.round(row.cumulative_invested ?? 0) }
                : Math.round(row.cumulative_invested ?? 0);

            let swpMoCell: ExcelCellValue = 0;
            if (isPureSwp) {
                swpMoCell = {
                    formula: `ROUND(${swpWdRef}*POWER(1+${swpStepupRef}, A${r}-1), 2)`,
                    result: Math.round(row.swp_monthly ?? 0),
                };
            } else if (inputs.enable_swp) {
                swpMoCell = {
                    formula: `IF(A${r}>${sipYearsRef}, ROUND(${swpWdRef}*POWER(1+${swpStepupRef}, A${r}-${sipYearsRef}-1), 2), 0)`,
                    result: Math.round(row.swp_monthly ?? 0),
                };
            }

            const monthlyRateExpr = isPureSwp
                ? `${swpRateRef}/12`
                : inputs.enable_swp
                    ? `IF(A${r}<=${sipYearsRef}, ${rateRef}, ${swpRateRef})/12`
                    : `${rateRef}/12`;
            const netMonthlyExpr = swpMoCol && sipMoCol
                ? `(${sipMoCol}${r}-${swpMoCol}${r})`
                : sipMoCol
                    ? `${sipMoCol}${r}`
                    : swpMoCol
                        ? `(-${swpMoCol}${r})`
                        : '0';

            const closingCell: ExcelCellValue = {
                formula: `MAX(0, FV(${monthlyRateExpr}, 12, -(${netMonthlyExpr}), -${beginCol}${r}, 1))`,
                result: Math.round(row.combined_total ?? 0),
            };

            let annWdCell: ExcelCellValue = 0;
            if (swpMoCol && annContribCol) {
                annWdCell = {
                    formula: `IF(${closingCol}${r}>0, ROUND(${swpMoCol}${r}*12, 2), MIN(ROUND(${swpMoCol}${r}*12, 2), MAX(0, ${beginCol}${r}+${annContribCol}${r})))`,
                    result: Math.round(annualWithdrawalNum),
                };
            }

            const interestExpr = annContribCol && annWdCol
                ? `${closingCol}${r}-(${beginCol}${r}+${annContribCol}${r}-${annWdCol}${r})`
                : annContribCol
                    ? `${closingCol}${r}-(${beginCol}${r}+${annContribCol}${r})`
                    : `${closingCol}${r}-${beginCol}${r}`;
            const interestCell: ExcelCellValue = {
                formula: `ROUND(${interestExpr}, 0)`,
                result: Math.round(row.interest ?? 0),
            };

            const cumWdExpr = annWdCol ? `+SUM(${annWdCol}$${firstDataRow}:${annWdCol}${r})` : '';
            const postTaxCell: ExcelCellValue = cumInvCol
                ? {
                    formula: `MAX(0, ROUND(${closingCol}${r}-MAX(0,(${closingCol}${r}${cumWdExpr}-${cumInvCol}${r})-125000)*0.125, 0))`,
                    result: Math.round(postTaxNum ?? 0),
                }
                : Math.round(postTaxNum ?? 0);

            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: yearCell,
                beginBalance: beginCell,
                sipMonthly: sipMoCell,
                annualContribution: annContribCell,
                cumulativeInvested: cumInvCell,
                swpMonthly: swpMoCell,
                annualWithdrawal: annWdCell,
                interest: interestCell,
                closingBalance: closingCell,
                postTax: postTaxCell,
            };
            return activeCols.map((c) => byField[c.field]);
        }

        // ----------------------------------------------------------------
        // B. Closed-Form Specialized Modes (EMI, CI, FD, PPF, CAGR, Inflation)
        // ----------------------------------------------------------------
        if (calcType === 'emi') {
            const pRef = inputRef.get('emi_principal') ?? String(row.begin_balance ?? 0);
            const rRef = inputRef.get('emi_rate') ?? '0.085';
            const yRef = inputRef.get('emi_years') ?? String(results.length);
            const emiCol = sipMoCol ?? 'C';

            const yearCell: ExcelCellValue = idx === 0 ? row.year : { formula: `A${r - 1}+1`, result: row.year };
            const beginCell: ExcelCellValue = idx === 0
                ? { formula: pRef, result: Math.round(row.begin_balance ?? 0) }
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };
            const emiCell: ExcelCellValue = {
                formula: `IF(A${r}<=${yRef}, ROUND(-PMT(${rRef}/12, ${yRef}*12, ${pRef}), 2), 0)`,
                result: Math.round(row.sip_monthly ?? 0),
            };
            const closingCell: ExcelCellValue = {
                formula: `IF(A${r}>=${yRef}, 0, MAX(0, FV(${rRef}/12, A${r}*12, -${emiCol}${r}, -${pRef}, 0)))`,
                result: Math.round(row.combined_total ?? 0),
            };
            const principalYrCell: ExcelCellValue = {
                formula: `MAX(0, ${beginCol}${r}-${closingCol}${r})`,
                result: Math.round(row.annual_contribution ?? 0),
            };
            const cumPrincipalCell: ExcelCellValue = annContribCol && cumInvCol
                ? idx === 0
                    ? { formula: `${annContribCol}${r}`, result: Math.round(row.cumulative_invested ?? 0) }
                    : { formula: `${cumInvCol}${r - 1}+${annContribCol}${r}`, result: Math.round(row.cumulative_invested ?? 0) }
                : Math.round(row.cumulative_invested ?? 0);
            const interestCell: ExcelCellValue = annContribCol
                ? { formula: `MAX(0, ${emiCol}${r}*12-${annContribCol}${r})`, result: Math.round(row.interest ?? 0) }
                : Math.round(row.interest ?? 0);

            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: yearCell,
                beginBalance: beginCell,
                sipMonthly: emiCell,
                annualContribution: principalYrCell,
                cumulativeInvested: cumPrincipalCell,
                swpMonthly: 0,
                annualWithdrawal: 0,
                interest: interestCell,
                closingBalance: closingCell,
                postTax: closingCell,
            };
            return activeCols.map((c) => byField[c.field]);
        }

        if (calcType === 'compound_interest') {
            const pRef = inputRef.get('ci_principal') ?? String(row.begin_balance ?? 0);
            const rRef = inputRef.get('ci_rate') ?? '0.12';
            const freqRef = inputRef.get('ci_frequency') ?? String(payload.ci_frequency ?? 12);

            const beginCell: ExcelCellValue = idx === 0
                ? { formula: pRef, result: Math.round(row.begin_balance ?? 0) }
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };
            const closingCell: ExcelCellValue = {
                formula: `${beginCol}${r}*POWER(1+${rRef}/MAX(1,${freqRef}), MAX(1,${freqRef}))`,
                result: Math.round(row.combined_total ?? 0),
            };
            const interestCell: ExcelCellValue = {
                formula: `ROUND(${closingCol}${r}-${beginCol}${r}, 0)`,
                result: Math.round(row.interest ?? 0),
            };
            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: row.year,
                beginBalance: beginCell,
                sipMonthly: 0,
                annualContribution: idx === 0 ? { formula: pRef, result: Math.round(row.annual_contribution ?? 0) } : 0,
                cumulativeInvested: { formula: pRef, result: Math.round(row.cumulative_invested ?? 0) },
                swpMonthly: 0,
                annualWithdrawal: 0,
                interest: interestCell,
                closingBalance: closingCell,
                postTax: cumInvCol
                    ? { formula: `MAX(0, ROUND(${closingCol}${r}-MAX(0,(${closingCol}${r}-${cumInvCol}${r})-125000)*0.125, 0))`, result: Math.round(postTaxNum ?? 0) }
                    : Math.round(postTaxNum ?? 0),
            };
            return activeCols.map((c) => byField[c.field]);
        }

        if (calcType === 'ppf') {
            const depRef = inputRef.get('ppf_deposit') ?? String(row.annual_contribution ?? 150000);
            const rRef = inputRef.get('ppf_rate') ?? '0.071';
            const isMonthly = String(payload.ppf_timing ?? 'beginning') === 'monthly';

            const beginCell: ExcelCellValue = idx === 0
                ? 0
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };
            const depCell: ExcelCellValue = {
                formula: `MIN(150000, MAX(0, ${depRef}))`,
                result: Math.round(row.annual_contribution ?? 0),
            };
            const cumDepCell: ExcelCellValue = annContribCol && cumInvCol
                ? idx === 0
                    ? { formula: `${annContribCol}${r}`, result: Math.round(row.cumulative_invested ?? 0) }
                    : { formula: `${cumInvCol}${r - 1}+${annContribCol}${r}`, result: Math.round(row.cumulative_invested ?? 0) }
                : Math.round(row.cumulative_invested ?? 0);
            const interestCell: ExcelCellValue = annContribCol
                ? {
                    formula: isMonthly
                        ? `ROUND((${beginCol}${r}+${annContribCol}${r}*6.5/12)*${rRef}, 0)`
                        : `ROUND((${beginCol}${r}+${annContribCol}${r})*${rRef}, 0)`,
                    result: Math.round(row.interest ?? 0),
                }
                : Math.round(row.interest ?? 0);
            const closingCell: ExcelCellValue = annContribCol
                ? {
                    formula: `${beginCol}${r}+${annContribCol}${r}+${colLetterByField.get('interest') ?? 'F'}${r}`,
                    result: Math.round(row.combined_total ?? 0),
                }
                : Math.round(row.combined_total ?? 0);

            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: row.year,
                beginBalance: beginCell,
                sipMonthly: 0,
                annualContribution: depCell,
                cumulativeInvested: cumDepCell,
                swpMonthly: 0,
                annualWithdrawal: 0,
                interest: interestCell,
                closingBalance: closingCell,
                postTax: { formula: `${closingCol}${r}`, result: Math.round(postTaxNum ?? 0) },
            };
            return activeCols.map((c) => byField[c.field]);
        }

        if (calcType === 'fd' && String(payload.fd_frequency ?? 'cumulative') === 'cumulative' && Number(payload.fd_years ?? results.length) % 1 === 0) {
            const pRef = inputRef.get('fd_principal') ?? String(row.begin_balance ?? 0);
            const rRef = inputRef.get('fd_rate') ?? '0.07';
            const seniorBonus = String(payload.fd_senior ?? '0') === '1' ? '+0.005' : '';
            const beginCell: ExcelCellValue = idx === 0
                ? { formula: pRef, result: Math.round(row.begin_balance ?? 0) }
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };
            const closingCell: ExcelCellValue = {
                formula: `${beginCol}${r}*POWER(1+(${rRef}${seniorBonus})/4, 4)`,
                result: Math.round(row.combined_total ?? 0),
            };
            const interestCell: ExcelCellValue = {
                formula: `ROUND(${closingCol}${r}-${beginCol}${r}, 0)`,
                result: Math.round(row.interest ?? 0),
            };
            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: row.year,
                beginBalance: beginCell,
                sipMonthly: 0,
                annualContribution: idx === 0 ? { formula: pRef, result: Math.round(row.annual_contribution ?? 0) } : 0,
                cumulativeInvested: { formula: pRef, result: Math.round(row.cumulative_invested ?? 0) },
                swpMonthly: 0,
                annualWithdrawal: 0,
                interest: interestCell,
                closingBalance: closingCell,
                postTax: Math.round(postTaxNum ?? 0),
            };
            return activeCols.map((c) => byField[c.field]);
        }

        if (calcType === 'inflation') {
            const amtRef = inputRef.get('inf_amount') ?? String(row.begin_balance ?? 0);
            const rateRef = inputRef.get('inf_rate') ?? '0.06';
            const beginCell: ExcelCellValue = idx === 0
                ? { formula: amtRef, result: Math.round(row.begin_balance ?? 0) }
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };
            const closingCell: ExcelCellValue = {
                formula: `${amtRef}*POWER(1+${rateRef}, A${r})`,
                result: Math.round(row.combined_total ?? 0),
            };
            const escCell: ExcelCellValue = {
                formula: `ROUND(${closingCol}${r}-${beginCol}${r}, 0)`,
                result: Math.round(row.interest ?? 0),
            };
            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: row.year,
                beginBalance: beginCell,
                sipMonthly: 0,
                annualContribution: { formula: amtRef, result: Math.round(row.annual_contribution ?? 0) },
                cumulativeInvested: { formula: amtRef, result: Math.round(row.cumulative_invested ?? 0) },
                swpMonthly: 0,
                annualWithdrawal: 0,
                interest: escCell,
                closingBalance: closingCell,
                postTax: closingCell,
            };
            return activeCols.map((c) => byField[c.field]);
        }

        if (calcType === 'cagr') {
            const initRef = inputRef.get('cagr_initial') ?? String(row.begin_balance ?? 0);
            const finalRef = inputRef.get('cagr_final') ?? String(row.combined_total ?? 0);
            const yrsRef = inputRef.get('cagr_years') ?? String(results.length);
            const beginCell: ExcelCellValue = idx === 0
                ? { formula: initRef, result: Math.round(row.begin_balance ?? 0) }
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };
            const closingCell: ExcelCellValue = {
                formula: `${initRef}*POWER(MAX(0.01, ${finalRef}/${initRef}), A${r}/MAX(1, ${yrsRef}))`,
                result: Math.round(row.combined_total ?? 0),
            };
            const gainCell: ExcelCellValue = {
                formula: `ROUND(${closingCol}${r}-${beginCol}${r}, 0)`,
                result: Math.round(row.interest ?? 0),
            };
            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: row.year,
                beginBalance: beginCell,
                sipMonthly: 0,
                annualContribution: idx === 0 ? { formula: initRef, result: Math.round(row.annual_contribution ?? 0) } : 0,
                cumulativeInvested: { formula: initRef, result: Math.round(row.cumulative_invested ?? 0) },
                swpMonthly: 0,
                annualWithdrawal: 0,
                interest: gainCell,
                closingBalance: closingCell,
                postTax: cumInvCol
                    ? { formula: `MAX(0, ROUND(${closingCol}${r}-MAX(0,(${closingCol}${r}-${cumInvCol}${r})-125000)*0.125, 0))`, result: Math.round(postTaxNum ?? 0) }
                    : Math.round(postTaxNum ?? 0),
            };
            return activeCols.map((c) => byField[c.field]);
        }

        // ----------------------------------------------------------------
        // C. Statutory / Multi-Rule Modes (exact engine figures preserved)
        // ----------------------------------------------------------------
        const mapVal: Record<ScheduleFieldKey, number> = {
            year: row.year,
            beginBalance: Math.round(row.begin_balance ?? 0),
            sipMonthly: Math.round(row.sip_monthly ?? 0),
            annualContribution: Math.round(row.annual_contribution ?? 0),
            cumulativeInvested: Math.round(row.cumulative_invested ?? 0),
            swpMonthly: Math.round(row.swp_monthly ?? 0),
            annualWithdrawal: Math.round(annualWithdrawalNum),
            interest: Math.round(row.interest ?? 0),
            closingBalance: Math.round(row.combined_total ?? 0),
            postTax: Math.round(postTaxNum ?? 0),
        };
        return activeCols.map((c) => mapVal[c.field]);
    });
}

/**
 * Builds Sheet 3 ('What-If & Milestones') with live sensitivity matrix, Goal SIP Solver, and Milestone Finder.
 */
function buildWhatIfAndMilestonesSheet(opts: {
    wb: ExcelJS.Workbook;
    calcType: string;
    inputs: InvestmentInputs;
    payload: Record<string, string | number | boolean>;
    results: YearResult[];
    sheetName: string;
    firstDataRow: number;
    lastDataRow: number;
    finalCol: string;
    currFmt: string;
    pctFmt: string;
    theme: ExcelThemePalette;
    inputRef: Map<string, string>;
    advisorProfile?: AdvisorProfile | null;
}): void {
    const {
        wb,
        calcType,
        inputs,
        payload,
        results,
        sheetName,
        firstDataRow,
        lastDataRow,
        finalCol,
        currFmt,
        pctFmt,
        theme,
        inputRef,
        advisorProfile,
    } = opts;

    const ws = wb.addWorksheet('What-If & Milestones');
    configureWorksheetPrintAndView(ws, {
        tabColorHex: theme.tabColor,
        freezeRow: 0,
        showGridLines: false,
        landscape: true,
    });
    ws.getColumn(1).width = 28;
    ws.getColumn(2).width = 24;
    ws.getColumn(3).width = 24;
    ws.getColumn(4).width = 24;

    addSheetBanner(ws, {
        title: 'What-If Sensitivity, Goal Solver & Milestone Tracker',
        subtitle: 'All Scenarios Recalculate Live From Sheet 1 Inputs',
        colCount: 4,
        theme,
        advisorProfile,
    });

    const ref = `'${sheetName}'`;
    const isAccumulationLike =
        calcType === 'combo'
        || calcType === 'sip'
        || calcType === 'stepup'
        || calcType === 'lumpsum'
        || calcType === 'target_corpus'
        || calcType === 'compound_interest'
        || calcType === 'ppf'
        || calcType === 'fd';

    // ------------------------------------------------------------------
    // Tool 1: 5x3 Sensitivity Matrix
    // ------------------------------------------------------------------
    if (calcType === 'emi') {
        const pRef = inputRef.get('emi_principal') ?? String(payload.emi_principal ?? 3000000);
        const rRef = inputRef.get('emi_rate') ?? '0.085';
        const yRef = inputRef.get('emi_years') ?? String(results.length);
        const deltas = [-0.015, -0.0075, 0, 0.0075, 0.015];
        const yearOffsets = [-5, 0, 5];

        const matrixCols: ExcelTableColumn[] = [
            { header: 'Interest Rate Scenario', key: 'rate', width: 28, align: 'left', numFmt: pctFmt },
            { header: 'Tenure - 5 Yrs (Monthly EMI)', key: 't1', width: 24, align: 'right', numFmt: currFmt },
            { header: 'Current Tenure (Monthly EMI)', key: 't2', width: 24, align: 'right', numFmt: currFmt },
            { header: 'Tenure + 5 Yrs (Monthly EMI)', key: 't3', width: 24, align: 'right', numFmt: currFmt },
        ];
        const matrixRows: ExcelCellValue[][] = deltas.map((d) => {
            const rateFormula = `MAX(0.01, ${rRef}+(${d}))`;
            return [
                { formula: rateFormula },
                ...yearOffsets.map((off) => ({
                    formula: `-PMT((${rateFormula})/12, MAX(1, ${yRef}+(${off}))*12, ${pRef})`,
                })),
            ];
        });

        addSectionHeading(ws, '1. Loan EMI Rate × Tenure Sensitivity Matrix', 4, theme, 'LIVE PMT() SOLVER');
        addStyledDataTable(ws, {
            columns: matrixCols,
            rows: matrixRows,
            theme,
            freezeHeader: false,
            enableAutoFilter: false,
            cellStyler: (rowIdx, colIdx, _val, cell) => {
                if (rowIdx === 2 && colIdx === 2) {
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: theme.accentSoft } };
                    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: EXCEL_COLORS.slate900 } };
                }
            },
        });
    } else if (calcType === 'swp') {
        const corpusRef = inputRef.get('corpus') ?? inputRef.get('lumpsum') ?? String(inputs.corpus ?? 5000000);
        const wdRef = inputRef.get('swp_withdrawal') ?? String(inputs.swp_withdrawal || 35000);
        const rRef = inputRef.get('swp_rate') ?? String((inputs.swp_rate || 8) / 100);
        const yRef = inputRef.get('swp_years') ?? String(Math.max(1, inputs.swp_years || results.length));
        const deltas = [-0.03, -0.015, 0, 0.015, 0.03];
        const wdScales = [0.8, 1.0, 1.2];

        const matrixCols: ExcelTableColumn[] = [
            { header: 'Portfolio Return Scenario', key: 'rate', width: 28, align: 'left', numFmt: pctFmt },
            { header: 'Conservative (-20% Withdrawal)', key: 'w1', width: 24, align: 'right', numFmt: currFmt },
            { header: 'Current Planned Withdrawal', key: 'w2', width: 24, align: 'right', numFmt: currFmt },
            { header: 'Higher Payout (+20% Withdrawal)', key: 'w3', width: 24, align: 'right', numFmt: currFmt },
        ];
        const matrixRows: ExcelCellValue[][] = deltas.map((d) => {
            const rExpr = `MAX(0.01, ${rRef}+(${d}))`;
            return [
                { formula: rExpr },
                ...wdScales.map((scale) => ({
                    formula: `ROUND(MAX(0, FV(${rExpr}/12, MAX(1,${yRef})*12, (${wdRef}*${scale}), -${corpusRef}, 1)), 0)`,
                })),
            ];
        });

        addSectionHeading(ws, '1. SWP Return × Withdrawal Sustainability Matrix', 4, theme, 'ENDING CORPUS (FLAT WITHDRAWAL)');
        addStyledDataTable(ws, {
            columns: matrixCols,
            rows: matrixRows,
            theme,
            freezeHeader: false,
            enableAutoFilter: false,
            cellStyler: (rowIdx, colIdx, _val, cell) => {
                if (rowIdx === 2 && colIdx === 2) {
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: theme.accentSoft } };
                    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: EXCEL_COLORS.slate900 } };
                }
            },
        });
    } else if (calcType === 'inflation' || calcType === 'cagr') {
        const isInf = calcType === 'inflation';
        const baseRef = isInf
            ? (inputRef.get('inf_amount') ?? String(payload.inf_amount ?? 50000))
            : (inputRef.get('cagr_initial') ?? String(payload.cagr_initial ?? 100000));
        const rateExpr = isInf
            ? (inputRef.get('inf_rate') ?? '0.06')
            : `(POWER(MAX(0.01, (${inputRef.get('cagr_final') ?? '250000'})/(${baseRef})), 1/MAX(1, ${inputRef.get('cagr_years') ?? String(results.length)}))-1)`;
        const horizons = [5, 10, 15, 20, 25, 30];

        const hCols: ExcelTableColumn[] = [
            { header: 'Time Horizon (Years)', key: 'yr', width: 28, align: 'center', numFmt: '0" yrs"' },
            { header: isInf ? 'Projected Future Cost' : 'Projected Value at Implied CAGR', key: 'fv', width: 24, align: 'right', numFmt: currFmt },
            { header: 'Growth / Cost Multiplier', key: 'mult', width: 24, align: 'right', numFmt: '0.00"x"' },
            { header: isInf ? 'Today\'s Purchasing Power' : 'Total Wealth Gain', key: 'aux', width: 24, align: 'right', numFmt: currFmt },
        ];
        const hRows: ExcelCellValue[][] = horizons.map((yr) => [
            yr,
            { formula: `ROUND(${baseRef}*POWER(1+${rateExpr}, ${yr}), 0)` },
            { formula: `POWER(1+${rateExpr}, ${yr})` },
            isInf
                ? { formula: `ROUND(${baseRef}/POWER(1+${rateExpr}, ${yr}), 0)` }
                : { formula: `ROUND(${baseRef}*(POWER(1+${rateExpr}, ${yr})-1), 0)` },
        ]);

        addSectionHeading(
            ws,
            isInf ? '1. Long-Term Purchasing Power & Cost Escalation Table' : '1. Multi-Horizon Compounding Multiplier Table',
            4,
            theme,
            'LIVE POWER() PROJECTION'
        );
        addStyledDataTable(ws, {
            columns: hCols,
            rows: hRows,
            theme,
            freezeHeader: false,
            enableAutoFilter: false,
        });
    } else if (isAccumulationLike) {
        const rateKey = calcType === 'compound_interest' ? 'ci_rate' : calcType === 'ppf' ? 'ppf_rate' : calcType === 'fd' ? 'fd_rate' : 'rate';
        const yrsKey = calcType === 'compound_interest' ? 'ci_years' : calcType === 'ppf' ? 'ppf_years' : calcType === 'fd' ? 'fd_years' : 'years';
        const baseRateRef = inputRef.get(rateKey) ?? String((inputs.rate || 12) / 100);
        const baseYrsRef = inputRef.get(yrsKey) ?? String(Math.max(1, inputs.years || results.length));
        const sipRef = (calcType === 'lumpsum' || calcType === 'compound_interest' || calcType === 'fd' || calcType === 'ppf')
            ? '0'
            : (inputRef.get('sip') ?? '0');
        const stepupRef = (calcType === 'combo' || calcType === 'sip' || calcType === 'stepup' || calcType === 'target_corpus')
            ? (inputRef.get('stepup') ?? '0')
            : '0';
        const lumpsumRef = calcType === 'compound_interest'
            ? (inputRef.get('ci_principal') ?? '0')
            : calcType === 'fd'
                ? (inputRef.get('fd_principal') ?? '0')
                : calcType === 'ppf'
                    ? '0'
                    : (inputRef.get('lumpsum') ?? '0');

        const deltas = [-0.04, -0.02, 0, 0.02, 0.04];
        const yearOffsets = [-3, 0, 5];

        const matrixCols: ExcelTableColumn[] = [
            { header: 'Annual Return Scenario', key: 'rate', width: 28, align: 'left', numFmt: pctFmt },
            { header: 'Horizon - 3 Yrs', key: 'h1', width: 24, align: 'right', numFmt: currFmt },
            { header: 'Current Accumulation Horizon', key: 'h2', width: 24, align: 'right', numFmt: currFmt },
            { header: 'Horizon + 5 Yrs', key: 'h3', width: 24, align: 'right', numFmt: currFmt },
        ];

        const matrixRows: ExcelCellValue[][] = deltas.map((d) => {
            const rExpr = `MAX(0.01, ${baseRateRef}+(${d}))`;
            return [
                { formula: rExpr },
                ...yearOffsets.map((off) => {
                    const tExpr = `MAX(1, ${baseYrsRef}+(${off}))`;
                    if (calcType === 'ppf') {
                        const depRef = `MIN(150000, MAX(0, ${inputRef.get('ppf_deposit') ?? '150000'}))`;
                        return { formula: `ROUND(FV(${rExpr}, ${tExpr}, -(${depRef}), 0, 1), 0)` };
                    }
                    if (calcType === 'fd') {
                        return { formula: `ROUND(${lumpsumRef}*POWER(1+${rExpr}/4, 4*${tExpr}), 0)` };
                    }
                    if (calcType === 'compound_interest') {
                        const freqRef = inputRef.get('ci_frequency') ?? String(payload.ci_frequency ?? 12);
                        return { formula: `ROUND(${lumpsumRef}*POWER(1+${rExpr}/MAX(1,${freqRef}), MAX(1,${freqRef})*${tExpr}), 0)` };
                    }
                    const annFactor = `POWER(1+${rExpr}/12, 12)`;
                    const stepFactor = `(1+${stepupRef})`;
                    const yr1SipFv = `FV(${rExpr}/12, 12, -(${sipRef}), 0, 1)`;
                    const sipTotalExpr = `IF(ABS(${annFactor}-${stepFactor})<0.000001, ${yr1SipFv}*${tExpr}*POWER(${annFactor}, ${tExpr}-1), ${yr1SipFv}*(POWER(${annFactor}, ${tExpr})-POWER(${stepFactor}, ${tExpr}))/(${annFactor}-${stepFactor}))`;
                    const lumpTotalExpr = `${lumpsumRef}*POWER(${annFactor}, ${tExpr})`;
                    return { formula: `ROUND(${sipTotalExpr}+${lumpTotalExpr}, 0)` };
                }),
            ];
        });

        addSectionHeading(ws, '1. Return × Horizon What-If Sensitivity Matrix', 4, theme, 'CORPUS AT END OF ACCUMULATION');
        addStyledDataTable(ws, {
            columns: matrixCols,
            rows: matrixRows,
            theme,
            freezeHeader: false,
            enableAutoFilter: false,
            cellStyler: (rowIdx, colIdx, _val, cell) => {
                if (rowIdx === 2 && colIdx === 2) {
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: theme.accentSoft } };
                    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: EXCEL_COLORS.slate900 } };
                }
            },
        });
    }

    const spacerAfterMatrix = ws.addRow([]);
    spacerAfterMatrix.height = 10;

    // ------------------------------------------------------------------
    // Tool 2: Editable Target Goal SIP Solver (Wealth / Accumulation)
    // ------------------------------------------------------------------
    if (isAccumulationLike) {
        const rateKey = calcType === 'compound_interest' ? 'ci_rate' : calcType === 'ppf' ? 'ppf_rate' : calcType === 'fd' ? 'fd_rate' : 'rate';
        const yrsKey = calcType === 'compound_interest' ? 'ci_years' : calcType === 'ppf' ? 'ppf_years' : calcType === 'fd' ? 'fd_years' : 'years';
        const baseRateRef = inputRef.get(rateKey) ?? String((inputs.rate || 12) / 100);
        const baseYrsRef = inputRef.get(yrsKey) ?? String(Math.max(1, inputs.years || results.length));
        const lumpsumRef = calcType === 'compound_interest'
            ? (inputRef.get('ci_principal') ?? '0')
            : calcType === 'fd'
                ? (inputRef.get('fd_principal') ?? '0')
                : calcType === 'ppf'
                    ? '0'
                    : (inputRef.get('lumpsum') ?? '0');

        const projectedEnd = results[results.length - 1]?.combined_total ?? 0;
        const defaultTarget = Number(payload.target_corpus ?? (projectedEnd >= 10000000 ? 25000000 : 10000000));

        const goalRowNums = addSummaryTableSection(ws, {
            title: '2. Target Corpus SIP Solver',
            rightTag: 'EDIT TARGET GOAL BELOW',
            headers: ['Goal Planning Metric', 'Amount / Result', 'Notes'],
            rows: [
                {
                    label: 'Your Target Wealth Goal (Editable)',
                    value: defaultTarget,
                    numFmt: currFmt,
                    note: 'Shaded cell: type any goal (e.g., ₹2,00,00,000)',
                    editable: true,
                },
                {
                    label: 'Current Projected Ending Corpus',
                    value: { formula: `${ref}!${finalCol}${lastDataRow}` },
                    numFmt: currFmt,
                    note: `Linked directly to '${sheetName}'`,
                },
                {
                    label: 'Projected Surplus / (Shortfall)',
                    value: { formula: '0' }, // patched right below with exact cell addresses
                    numFmt: currFmt,
                    note: 'Positive = ahead of target; negative = shortfall',
                    highlight: 'positive',
                },
                {
                    label: 'Required Flat Monthly SIP (No Step-Up)',
                    value: { formula: '0' }, // patched right below with exact cell addresses
                    numFmt: currFmt,
                    note: 'Monthly SIP needed at Sheet 1 rate & tenure to hit Target Goal',
                    highlight: 'total',
                },
            ],
            colCount: 4,
            theme,
        });

        const targetCell = `B${goalRowNums[0]}`;
        const projCell = `B${goalRowNums[1]}`;
        ws.getCell(`B${goalRowNums[2]}`).value = { formula: `${projCell}-${targetCell}` };
        ws.getCell(`B${goalRowNums[3]}`).value = {
            formula: `MAX(0, -PMT(${baseRateRef}/12, MAX(1,${baseYrsRef})*12, -${lumpsumRef}, ${targetCell}, 1))`,
        };
    }

    // ------------------------------------------------------------------
    // Tool 3: ₹10L to ₹10 Cr Milestone Year Finder (Monotonic Growth)
    // ------------------------------------------------------------------
    if (isAccumulationLike) {
        const milestones = [
            { label: '₹10 Lakh Milestone', amount: 1000000 },
            { label: '₹25 Lakh Milestone', amount: 2500000 },
            { label: '₹50 Lakh Milestone', amount: 5000000 },
            { label: '₹1 Crore Club', amount: 10000000 },
            { label: '₹2 Crore Milestone', amount: 20000000 },
            { label: '₹5 Crore Freedom', amount: 50000000 },
            { label: '₹10 Crore Legacy', amount: 100000000 },
        ];

        const closingRange = `${ref}!$${finalCol}$${firstDataRow}:$${finalCol}$${lastDataRow}`;
        const yearRange = `${ref}!$A$${firstDataRow}:$A$${lastDataRow}`;

        addSectionHeading(ws, '3. Wealth Milestone Year Tracker', 4, theme, 'AUTO-DETECTED FROM SCHEDULE');
        const mCols: ExcelTableColumn[] = [
            { header: 'Wealth Milestone', key: 'name', width: 28, align: 'left' },
            { header: 'Target Corpus (₹)', key: 'target', width: 24, align: 'right', numFmt: currFmt },
            { header: 'Year Reached', key: 'yr', width: 24, align: 'center' },
            { header: 'Status', key: 'status', width: 24, align: 'center' },
        ];

        const firstMilestoneExcelRow = ws.rowCount + 2; // header row = rowCount + 1
        const mRows: ExcelCellValue[][] = milestones.map((m, idx) => {
            const r = firstMilestoneExcelRow + idx;
            return [
                m.label,
                m.amount,
                {
                    formula: `IF(MAX(${closingRange})<B${r}, "Beyond Horizon", INDEX(${yearRange}, COUNTIF(${closingRange}, "<"&B${r})+1))`,
                },
                {
                    formula: `IF(MAX(${closingRange})>=B${r}, "Achieved", "Keep Investing")`,
                },
            ];
        });

        addStyledDataTable(ws, {
            columns: mCols,
            rows: mRows,
            theme,
            freezeHeader: false,
            enableAutoFilter: false,
            cellStyler: (_rowIdx, colIdx, _val, cell) => {
                if (colIdx === 2 || colIdx === 3) {
                    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: theme.accentDark } };
                }
            },
        });
    }

    addDisclosureFooter(
        ws,
        [
            'Note: Sensitivity projections assume continuous monthly compounding across the accumulation horizon at your Sheet 1 Step-Up rate.',
            'Generated privately (zero-upload) via sipswpcalculator.com',
        ],
        4
    );
}
