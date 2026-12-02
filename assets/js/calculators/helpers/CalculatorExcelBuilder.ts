import type { InvestmentInputs, YearResult } from '../../types/index.ts';
import { CalculatorRegistry } from '../constants/CalculatorRegistry.ts';
import { ModeTableSchema } from '../constants/ModeTableSchema.ts';
import type { AdvisorProfile } from '../controllers/PdfExportController.ts';
import {
    addDisclosureFooter,
    addExecutiveBrandHeader,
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
    type ExcelTableColumn,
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

/**
 * Builds a styled, branded 2-sheet ExcelJS workbook for any of the 19 calculator modes.
 * Kept free of DOM/Analytics imports so it executes cleanly in both browser and Node test runtimes.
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
        `${shareTitle} — Financial Model`,
        `${calcType.toUpperCase()} Financial Projection`
    );

    // ------------------------------------------------------------------
    // Prepare Active Schedule Columns (omit unused '—' and duplicate cols)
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
        // Avoid identical adjacent Closing Balance + Post-Tax duplicate column (e.g. EMI, Inflation)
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

    const scheduleRows: ExcelCellValue[][] = results.map((row) => {
        const legacyRow = row as YearResult & { swp_annual_payout?: number };
        const annualWithdrawal = row.annual_withdrawal ?? legacyRow.swp_annual_payout ?? 0;
        const postTax = row.post_tax_total ?? row.combined_total;

        const mapVal: Record<ScheduleFieldKey, number> = {
            year: row.year,
            beginBalance: Math.round(row.begin_balance ?? 0),
            sipMonthly: Math.round(row.sip_monthly ?? 0),
            annualContribution: Math.round(row.annual_contribution ?? 0),
            cumulativeInvested: Math.round(row.cumulative_invested ?? 0),
            swpMonthly: Math.round(row.swp_monthly ?? 0),
            annualWithdrawal: Math.round(annualWithdrawal),
            interest: Math.round(row.interest ?? 0),
            closingBalance: Math.round(row.combined_total ?? 0),
            postTax: Math.round(postTax ?? 0),
        };

        return activeCols.map((c) => mapVal[c.field]);
    });

    const hasWithdrawnData = schema.excel.summary.includeWithdrawnRow
        || results.some((r) => (r.annual_withdrawal ?? 0) > 0 || (r.cumulative_withdrawals ?? 0) > 0);

    // Header banner occupies rows 1-3, table header row = 4, data rows = 5..(4 + N)
    const firstDataRow = 5;
    const lastDataRow = results.length > 0 ? 4 + results.length : 4;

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

    // ------------------------------------------------------------------
    // Sheet 1: Summary & Inputs (Executive Dashboard Layout)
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
        title: `${shareTitle} — Financial Model`,
        subtitle: `${calcType.replace(/_/g, ' ').toUpperCase()} Projection & Wealth Summary`,
        metaLine: `Generated: ${generatedDate}  •  100% Browser-Computed  •  sipswpcalculator.com`,
        colCount: 4,
        theme,
        advisorProfile,
    });

    const ref = `'${sheetName}'`;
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

    // KPI Highlight Cards Strip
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

    // Active Calculator Parameters Section
    const isSpecialized = CalculatorRegistry.isSpecializedMode(calcType);
    const paramRows: ExcelSummaryRow[] = [];
    let inflationParamIndex = -1;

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
            let numFmt: string | undefined;
            if (Number.isFinite(numVal)) {
                if (/(rate|pct|percent|stepup|inflation|yield|roi|vpf|annuity_pct|slab)/.test(lowerKey)) {
                    numFmt = '0.00"%"';
                } else if (/(year|tenure|age|month)/.test(lowerKey)) {
                    numFmt = '0';
                } else {
                    numFmt = currFmt;
                }
            }
            if (lowerKey.includes('inflation')) {
                inflationParamIndex = paramRows.length;
            }
            paramRows.push({
                label,
                value: Number.isFinite(numVal) ? numVal : String(val),
                numFmt,
                note: '',
            });
        });
    } else {
        const isPureSwp = calcType === 'swp';
        const isLumpsumOnly = calcType === 'lumpsum';

        if (!isPureSwp && !isLumpsumOnly) {
            paramRows.push(
                { label: 'Monthly SIP', value: inputs.sip, numFmt: currFmt, note: 'Monthly investment contribution' },
                { label: 'Investment Tenure', value: inputs.years, numFmt: '0" yrs"', note: 'Accumulation horizon' },
                { label: 'Expected Annual Return', value: inputs.rate, numFmt: '0.00"%"', note: 'Annualized compounding rate (CAGR)' },
                { label: 'Annual Step-Up', value: inputs.stepup, numFmt: '0.00"%"', note: 'Yearly SIP escalation rate' }
            );
        } else if (isLumpsumOnly) {
            paramRows.push(
                { label: 'Investment Tenure', value: inputs.years, numFmt: '0" yrs"', note: 'Compounding horizon' },
                { label: 'Expected Annual Return', value: inputs.rate, numFmt: '0.00"%"', note: 'Annualized compounding rate (CAGR)' }
            );
        }

        if (isLumpsumOnly || inputs.lumpsum > 0) {
            paramRows.push({
                label: 'Initial Lumpsum',
                value: inputs.lumpsum,
                numFmt: currFmt,
                note: 'Day-1 seed capital',
            });
        }

        if (inputs.enable_swp) {
            if (inputs.corpus !== undefined && inputs.corpus > 0) {
                paramRows.push({
                    label: 'Starting SWP Corpus',
                    value: inputs.corpus,
                    numFmt: currFmt,
                    note: 'Standalone SWP principal',
                });
            }
            paramRows.push(
                { label: 'SWP Monthly Withdrawal', value: inputs.swp_withdrawal, numFmt: currFmt, note: 'Initial monthly retirement payout' },
                { label: 'SWP Tenure', value: inputs.swp_years, numFmt: '0" yrs"', note: 'Systematic withdrawal horizon' },
                { label: 'SWP Annual Return', value: inputs.swp_rate, numFmt: '0.00"%"', note: 'Retirement portfolio annual return' },
                { label: 'SWP Annual Step-Up', value: inputs.swp_stepup, numFmt: '0.00"%"', note: 'Yearly withdrawal escalation' }
            );
        }

        paramRows.push({
            label: 'Expected Inflation',
            value: inputs.inflation,
            numFmt: '0.00"%"',
            note: 'Annual purchasing power erosion',
        });
        inflationParamIndex = paramRows.length - 1;
    }

    const paramRowNumbers = addSummaryTableSection(wsSummary, {
        title: 'Active Calculator Parameters',
        rightTag: `${calcType.replace(/_/g, ' ').toUpperCase()} INPUTS`,
        headers: ['Parameter', 'Value', 'Assumption Notes'],
        rows: paramRows,
        colCount: 4,
        theme,
    });

    const inflationRowNum = inflationParamIndex >= 0 ? (paramRowNumbers[inflationParamIndex] ?? 0) : 0;

    // Headline KPI Summary Table (Formula-linked to Sheet 2)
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
                            formula: `B${corpusRowNum}/POWER(1+B${inflationRowNum}/100,${totalYears})`,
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
            `Generated privately (zero-upload) via sipswpcalculator.com  •  All Sheet 1 KPIs are dynamically linked via Excel formulas to '${sheetName}'.`,
        ],
        4
    );

    // ------------------------------------------------------------------
    // Sheet 2: Mode-Specific Yearly Schedule
    // ------------------------------------------------------------------
    const wsSchedule = wb.addWorksheet(sheetName);
    addSheetBanner(wsSchedule, {
        title: `${shareTitle} — ${sheetName}`,
        subtitle: `${results.length} ${results.length === 1 ? 'Period' : 'Periods'}  •  Currency: ${sym}`,
        colCount: activeCols.length,
        theme,
        advisorProfile,
    });

    addStyledDataTable(wsSchedule, {
        columns: activeCols.map((c) => c.column),
        rows: scheduleRows,
        totalRow,
        theme,
        freezeHeader: true,
        enableAutoFilter: true,
    });

    return wb;
}
