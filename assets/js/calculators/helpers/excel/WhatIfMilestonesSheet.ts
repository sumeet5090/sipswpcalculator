import type ExcelJS from 'exceljs';
import type { InvestmentInputs, YearResult } from '../../../types/index.ts';
import type { AdvisorProfile } from '../../controllers/PdfExportController.ts';
import {
    EXCEL_COLORS,
    addDisclosureFooter,
    addSectionHeading,
    addSheetBanner,
    addStyledDataTable,
    addSummaryTableSection,
    configureWorksheetPrintAndView,
    type ExcelCellValue,
    type ExcelTableColumn,
    type ExcelThemePalette,
} from '../ExcelWorkbookDesigner.ts';

/**
 * Builds Sheet 3 ('What-If & Milestones') with live sensitivity matrix, Goal SIP Solver, and Milestone Finder.
 */
export function buildWhatIfAndMilestonesSheet(opts: {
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
                    value: { formula: '0' },
                    numFmt: currFmt,
                    note: 'Positive = ahead of target; negative = shortfall',
                    highlight: 'positive',
                },
                {
                    label: 'Required Flat Monthly SIP (No Step-Up)',
                    value: { formula: '0' },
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

        const firstMilestoneExcelRow = ws.rowCount + 2;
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
            'Prepared via sipswpcalculator.com',
        ],
        4
    );
}
