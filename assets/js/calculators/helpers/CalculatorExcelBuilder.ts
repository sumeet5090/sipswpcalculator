import type { InvestmentInputs, YearResult } from '../../types/index.ts';
import { CalculatorRegistry } from '../constants/CalculatorRegistry.ts';
import { ModeTableSchema } from '../constants/ModeTableSchema.ts';
import type { AdvisorProfile } from '../controllers/PdfExportController.ts';
import {
    addDataBarFormatting,
    addDisclosureFooter,
    addExecutiveBrandHeader,
    addInteractiveGuideBanner,
    addKpiStrip,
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
} from './ExcelWorkbookDesigner.ts';
import {
    CORE_FORMULA_MODES,
    buildLiveScheduleRows,
    type ActiveScheduleColumn,
    type ScheduleFieldKey,
} from './excel/CalculatorScheduleBuilder.ts';
import { buildWhatIfAndMilestonesSheet } from './excel/WhatIfMilestonesSheet.ts';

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
        metaLine: `Prepared: ${generatedDate}  •  sipswpcalculator.com`,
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
        || 'Disclaimer: Mutual fund and financial projections are illustrative models based on user-entered assumptions and are not guaranteed returns or personalised investment advice.';
    addDisclosureFooter(
        wsSummary,
        [
            disclaimerText,
            `Prepared via sipswpcalculator.com  •  All schedules & KPIs recalculate live in Excel, Google Sheets, and LibreOffice.`,
        ],
        4
    );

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
