import type ExcelJS from 'exceljs';
import type { CheckupWorkbookParams } from '../../controllers/CheckupExcelExporter.ts';
import {
    EXCEL_COLORS,
    EXCEL_THEMES,
    addCompactAssumptionsStrip,
    addDataBarFormatting,
    addSheetBanner,
    addStyledDataTable,
    applyListDropdown,
    type ExcelCellValue,
    type ExcelTableColumn,
} from '../ExcelWorkbookDesigner.ts';

export interface CheckupSheetBounds {
    schemeFirstRow: number;
    schemeLastRow: number;
    taxFirstRow: number;
    taxLastRow: number;
    lotFirstRow: number;
    lotLastRow: number;
    bucketFirstRow: number;
    bucketLastRow: number;
    fdFirstRow: number;
    fdLastRow: number;
    hasSchemes: boolean;
    hasTaxRecs: boolean;
    hasFdSwp: boolean;
}

export function appendCheckupDetailSheets(
    wb: ExcelJS.Workbook,
    params: CheckupWorkbookParams,
    bounds: CheckupSheetBounds,
    currFmt: string,
    pctFmt: string
): void {
    const {
        schemeFirstRow,
        schemeLastRow,
        taxFirstRow,
        taxLastRow,
        lotFirstRow,
        lotLastRow,
        bucketFirstRow,
        bucketLastRow,
        fdFirstRow,
        fdLastRow,
        hasSchemes,
        hasTaxRecs,
    } = bounds;

    // Sheet 2: Fund Fee Checkup
    const wsSchemes = wb.addWorksheet('Fund Fee Checkup');
    addSheetBanner(wsSchemes, {
        title: 'Fund Fee & Actual Yearly Growth Checkup',
        subtitle: `${params.schemes.length} Schemes Audited  •  Edit Gross Return, Horizon, or TER Gap %`,
        colCount: 12,
        theme: EXCEL_THEMES.emerald,
        advisorProfile: params.advisorProfile,
    });
    const schemeAssump = addCompactAssumptionsStrip(
        wsSchemes,
        [
            { label: 'Gross Return:', value: 0.11, numFmt: pctFmt, editable: true },
            { label: 'Horizon (Yrs):', value: 10, numFmt: '0" yrs"', editable: true },
        ],
        12
    );
    const grossRetRef = schemeAssump[0] ?? '$B$4';
    const horizonRef = schemeAssump[1] ?? '$D$4';

    const schemeColumns: ExcelTableColumn[] = [
        { header: 'Family Member / PAN', key: 'owner', width: 20, align: 'left' },
        { header: 'Mutual Fund Scheme', key: 'scheme', width: 40, align: 'left' },
        { header: 'Folio', key: 'folio', width: 15, align: 'left' },
        { header: 'Plan Type', key: 'plan', width: 21, align: 'center' },
        { header: 'Asset Type', key: 'asset', width: 12, align: 'center' },
        { header: 'Invested Cost (₹)', key: 'cost', width: 18, align: 'right', numFmt: currFmt },
        { header: 'Current Value (₹)', key: 'value', width: 18, align: 'right', numFmt: currFmt },
        { header: 'Actual Yearly Growth (%)', key: 'xirr', width: 20, align: 'right', numFmt: pctFmt },
        { header: 'TER Gap (%)', key: 'terGap', width: 14, align: 'right', numFmt: pctFmt },
        { header: 'Extra Annual Fee (₹/yr)', key: 'annualFee', width: 21, align: 'right', numFmt: currFmt },
        { header: '10Y Compounded Fee Drag (₹)', key: 'dragFee', width: 25, align: 'right', numFmt: currFmt },
        { header: 'Switch Status', key: 'status', width: 18, align: 'center' },
    ];
    const schemeRows: ExcelCellValue[][] = params.schemes.map((s, idx) => {
        const r = schemeFirstRow + idx;
        const terGapDec = s.plan === 'regular' ? Number((s.regularErGapPct / 100).toFixed(4)) : 0;
        return [
            s.ownerLabel || 'Primary Holder',
            s.fundName,
            s.folio,
            s.plan === 'regular' ? 'Regular (Higher Fee)' : 'Direct (Low Fee)',
            s.category.toUpperCase(),
            s.investedCost,
            s.currentValue,
            s.xirrPct !== null ? Number((s.xirrPct / 100).toFixed(4)) : 'N/A',
            terGapDec,
            { formula: `ROUND(G${r}*I${r}, 0)`, result: s.annualExtraFeeInr },
            {
                formula: `MAX(0, ROUND(G${r}*(POWER(1+${grossRetRef}, ${horizonRef})-POWER(MAX(0.01, ${grossRetRef}-I${r}), ${horizonRef})), 0))`,
                result: s.horizonExtraFeeInr,
            },
            s.plan === 'regular' ? 'Pending' : 'Already Direct',
        ];
    });
    const schemeTotalRow: ExcelCellValue[] | undefined = schemeRows.length > 0
        ? [
            'TOTAL',
            `${schemeRows.length} Schemes`,
            '',
            '',
            '',
            { formula: `SUM(F${schemeFirstRow}:F${schemeLastRow})` },
            { formula: `SUM(G${schemeFirstRow}:G${schemeLastRow})` },
            '',
            '',
            { formula: `SUM(J${schemeFirstRow}:J${schemeLastRow})` },
            { formula: `SUM(K${schemeFirstRow}:K${schemeLastRow})` },
            '',
        ]
        : undefined;

    addStyledDataTable(wsSchemes, {
        columns: schemeColumns,
        rows: schemeRows,
        totalRow: schemeTotalRow,
        theme: EXCEL_THEMES.emerald,
        cellStyler: (_rowIdx, colIdx, val, cell) => {
            if (colIdx === 3 && typeof val === 'string') {
                const isRegular = val.startsWith('Regular');
                cell.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: isRegular ? EXCEL_COLORS.rose50 : EXCEL_COLORS.emerald50 },
                };
                cell.font = {
                    name: 'Calibri',
                    size: 9.5,
                    bold: true,
                    color: { argb: isRegular ? EXCEL_COLORS.rose700 : EXCEL_COLORS.emerald700 },
                };
            }
            if (colIdx === 8) {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.inputBg } };
                cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: EXCEL_COLORS.inputText } };
            }
            if (colIdx === 9 || colIdx === 10) {
                cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: EXCEL_COLORS.rose700 } };
            }
        },
    });
    if (hasSchemes) {
        applyListDropdown(wsSchemes, 12, schemeFirstRow, schemeLastRow, 'Pending,Switched,Hold,Already Direct', 'Switch Status', 'Track Direct-plan transition');
        addDataBarFormatting(wsSchemes, `G${schemeFirstRow}:G${schemeLastRow}`, 1);
        addDataBarFormatting(wsSchemes, `K${schemeFirstRow}:K${schemeLastRow}`, 2);
    }

    // Sheet 3: Tax-Free Switch Plan
    const wsTax = wb.addWorksheet('Tax-Free Switch Plan');
    addSheetBanner(wsTax, {
        title: 'Oldest-Shares-First (FIFO) Tax-Free Switch Action Plan',
        subtitle: 'Section 198, Income-tax Act, 2025  •  Live Tax Rate & Execution Tracker',
        colCount: 11,
        theme: EXCEL_THEMES.indigo,
        advisorProfile: params.advisorProfile,
    });
    const taxAssump = addCompactAssumptionsStrip(
        wsTax,
        [
            { label: 'LTCG Tax + Cess:', value: 0.13, numFmt: pctFmt, editable: true },
            { label: 'Limit / PAN:', value: 125000, numFmt: currFmt, editable: true },
        ],
        11
    );
    const ltcgRateRef = taxAssump[0] ?? '$B$4';

    const taxColumns: ExcelTableColumn[] = [
        { header: 'Family Member / PAN', key: 'owner', width: 20, align: 'left' },
        { header: 'Mutual Fund Scheme', key: 'scheme', width: 38, align: 'left' },
        { header: 'Folio', key: 'folio', width: 15, align: 'left' },
        { header: 'Purchase Date (Oldest First)', key: 'date', width: 24, align: 'center' },
        { header: 'Days Held', key: 'days', width: 12, align: 'center', numFmt: '0' },
        { header: 'Units to Switch', key: 'units', width: 16, align: 'right', numFmt: '#,##0.000' },
        { header: 'Switch Value (₹)', key: 'switchVal', width: 18, align: 'right', numFmt: currFmt },
        { header: 'Tax-Free Profit Booked (₹)', key: 'gain', width: 24, align: 'right', numFmt: currFmt },
        { header: 'Indicative Tax Saved (₹)', key: 'saved', width: 22, align: 'right', numFmt: currFmt },
        { header: 'Exit-Load Caution (<380 Days)', key: 'caution', width: 26, align: 'center' },
        { header: 'Execution Status', key: 'status', width: 18, align: 'center' },
    ];
    const taxSheetRows: ExcelCellValue[][] = params.taxPlan.recommendations.map((rec, idx) => {
        const r = taxFirstRow + idx;
        return [
            rec.ownerLabel,
            rec.fundName,
            rec.folio,
            rec.purchaseDate,
            rec.holdingDays,
            rec.switchUnits,
            rec.switchAmountInr,
            rec.harvestedGainInr,
            { formula: `ROUND(H${r}*${ltcgRateRef}, 0)`, result: rec.taxSavedInr },
            rec.nearExitLoadRisk ? 'Check exit load window' : 'OK (>12 months)',
            'To Execute',
        ];
    });
    const taxTotalRow: ExcelCellValue[] | undefined = taxSheetRows.length > 0
        ? [
            'TOTAL',
            `${taxSheetRows.length} Recommended Switches`,
            '',
            '',
            '',
            '',
            { formula: `SUM(G${taxFirstRow}:G${taxLastRow})` },
            { formula: `SUM(H${taxFirstRow}:H${taxLastRow})` },
            { formula: `SUM(I${taxFirstRow}:I${taxLastRow})` },
            '',
            '',
        ]
        : undefined;

    addStyledDataTable(wsTax, {
        columns: taxColumns,
        rows: taxSheetRows,
        totalRow: taxTotalRow,
        theme: EXCEL_THEMES.indigo,
        cellStyler: (_rowIdx, colIdx, _val, cell) => {
            if (colIdx === 8) {
                cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: EXCEL_COLORS.emerald700 } };
            }
            if (colIdx === 9 && typeof _val === 'string') {
                const isWarn = _val.startsWith('Check');
                cell.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: isWarn ? EXCEL_COLORS.amber100 : EXCEL_COLORS.emerald50 },
                };
                cell.font = {
                    name: 'Calibri',
                    size: 9.5,
                    bold: true,
                    color: { argb: isWarn ? EXCEL_COLORS.amber800 : EXCEL_COLORS.emerald700 },
                };
            }
        },
    });
    if (hasTaxRecs) {
        applyListDropdown(wsTax, 11, taxFirstRow, taxLastRow, 'To Execute,Executed,Skipped', 'Execution Status', 'Track March 31 tax-harvest trades');
        addDataBarFormatting(wsTax, `H${taxFirstRow}:H${taxLastRow}`, 1);
    }

    // Sheet 4: Oldest Shares First Lots
    const wsLots = wb.addWorksheet('Oldest Shares First Lots');
    addSheetBanner(wsLots, {
        title: 'Complete Oldest-Shares-First (FIFO) Purchase Lots Ledger',
        subtitle: `${params.taxPlan.allLots.length} Active Unit Lots  •  Live Profit/Loss & Return %`,
        colCount: 11,
        theme: EXCEL_THEMES.indigo,
        advisorProfile: params.advisorProfile,
    });

    const lotColumns: ExcelTableColumn[] = [
        { header: 'Family Member / PAN', key: 'owner', width: 20, align: 'left' },
        { header: 'Fund Name', key: 'fund', width: 36, align: 'left' },
        { header: 'Purchase Date', key: 'date', width: 15, align: 'center' },
        { header: 'Category', key: 'cat', width: 12, align: 'center' },
        { header: 'Days Held', key: 'days', width: 12, align: 'center', numFmt: '0' },
        { header: 'Tax Type', key: 'taxType', width: 20, align: 'center' },
        { header: 'Units', key: 'units', width: 14, align: 'right', numFmt: '#,##0.000' },
        { header: 'Cost Value (₹)', key: 'cost', width: 18, align: 'right', numFmt: currFmt },
        { header: 'Current Value (₹)', key: 'curr', width: 18, align: 'right', numFmt: currFmt },
        { header: 'Profit / Loss (₹)', key: 'gain', width: 18, align: 'right', numFmt: currFmt },
        { header: 'Gain (%)', key: 'gainPct', width: 14, align: 'right', numFmt: pctFmt },
    ];
    const lotRows: ExcelCellValue[][] = params.taxPlan.allLots.map((l, idx) => {
        const r = lotFirstRow + idx;
        return [
            l.ownerLabel || 'Primary Holder',
            l.fundName,
            l.purchaseDate,
            l.category.toUpperCase(),
            l.holdingDays,
            l.isLongTerm ? 'Long-Term (>12M)' : 'Short-Term (<=12M)',
            l.units,
            l.costValue,
            l.currentValue,
            { formula: `I${r}-H${r}`, result: l.gainInr },
            { formula: `IF(H${r}>0, (I${r}-H${r})/H${r}, 0)`, result: l.costValue > 0 ? l.gainInr / l.costValue : 0 },
        ];
    });
    const lotTotalRow: ExcelCellValue[] | undefined = lotRows.length > 0
        ? [
            'TOTAL',
            `${lotRows.length} Lots`,
            '',
            '',
            '',
            '',
            '',
            { formula: `SUM(H${lotFirstRow}:H${lotLastRow})` },
            { formula: `SUM(I${lotFirstRow}:I${lotLastRow})` },
            { formula: `SUM(J${lotFirstRow}:J${lotLastRow})` },
            { formula: `IF(H${lotLastRow + 1}>0, J${lotLastRow + 1}/H${lotLastRow + 1}, 0)` },
        ]
        : undefined;

    addStyledDataTable(wsLots, {
        columns: lotColumns,
        rows: lotRows,
        totalRow: lotTotalRow,
        theme: EXCEL_THEMES.indigo,
        cellStyler: (rowIdx, colIdx, val, cell) => {
            if (colIdx === 5 && typeof val === 'string') {
                const isLtcg = val.startsWith('Long-Term');
                cell.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: isLtcg ? EXCEL_COLORS.emerald50 : EXCEL_COLORS.amber50 },
                };
                cell.font = {
                    name: 'Calibri',
                    size: 9.5,
                    bold: true,
                    color: { argb: isLtcg ? EXCEL_COLORS.emerald700 : EXCEL_COLORS.amber800 },
                };
            }
            if (colIdx === 9) {
                const lot = params.taxPlan.allLots[rowIdx];
                const isGain = (lot?.gainInr ?? 0) >= 0;
                cell.font = {
                    name: 'Calibri',
                    size: 9.5,
                    bold: true,
                    color: { argb: isGain ? EXCEL_COLORS.emerald700 : EXCEL_COLORS.rose700 },
                };
            }
        },
    });

    // Sheet 5: 3-Year Crash Safety Plan
    const wsBucket = wb.addWorksheet('3-Year Crash Safety Plan');
    addSheetBanner(wsBucket, {
        title: '3-Year Market Crash Safety & Bucket Rebalancing Schedule',
        subtitle: `Survival Horizon: ${params.threeBucket.survivedYears} Years`,
        colCount: 8,
        theme: EXCEL_THEMES.amber,
        advisorProfile: params.advisorProfile,
    });

    const bucketColumns: ExcelTableColumn[] = [
        { header: 'Year', key: 'year', width: 9, align: 'center', numFmt: '0' },
        { header: 'Annual Withdrawal (₹)', key: 'wd', width: 22, align: 'right', numFmt: currFmt },
        { header: 'Bucket 1: Safe Cash (₹)', key: 'b1', width: 22, align: 'right', numFmt: currFmt },
        { header: 'Bucket 2: Stability Debt (₹)', key: 'b2', width: 24, align: 'right', numFmt: currFmt },
        { header: 'Bucket 3: Equity Growth (₹)', key: 'b3', width: 24, align: 'right', numFmt: currFmt },
        { header: 'Total Portfolio End (₹)', key: 'tot', width: 22, align: 'right', numFmt: currFmt },
        { header: 'Equity Return (%)', key: 'ret', width: 18, align: 'right', numFmt: '0.0%' },
        { header: 'Rule Action', key: 'note', width: 46, align: 'left' },
    ];
    const bucketSheetRows: ExcelCellValue[][] = params.threeBucket.schedule.map((row) => [
        row.year,
        row.annualWithdrawalInr,
        row.bucket1EndInr,
        row.bucket2EndInr,
        row.bucket3EndInr,
        row.totalPortfolioEndInr,
        Number((row.equityReturnAppliedPct / 100).toFixed(4)),
        row.actionNote,
    ]);
    const bucketTotalRow: ExcelCellValue[] | undefined = bucketSheetRows.length > 0
        ? [
            'TOTAL',
            { formula: `SUM(B${bucketFirstRow}:B${bucketLastRow})` },
            { formula: `C${bucketLastRow}` },
            { formula: `D${bucketLastRow}` },
            { formula: `E${bucketLastRow}` },
            { formula: `F${bucketLastRow}` },
            '',
            'Ending portfolio & cumulative withdrawals across plan',
        ]
        : undefined;

    addStyledDataTable(wsBucket, {
        columns: bucketColumns,
        rows: bucketSheetRows,
        totalRow: bucketTotalRow,
        theme: EXCEL_THEMES.amber,
        cellStyler: (_rowIdx, colIdx, val, cell) => {
            if (colIdx === 6 && typeof val === 'number' && val < 0) {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.rose50 } };
                cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: EXCEL_COLORS.rose700 } };
            }
        },
    });
    if (bucketSheetRows.length > 1) {
        addDataBarFormatting(wsBucket, `F${bucketFirstRow}:F${bucketLastRow}`, 1);
    }

    // Sheet 6: Bank FD vs. Equity SWP Post-Tax Comparison
    if (params.fdVsSwp) {
        const wsFdSwp = wb.addWorksheet('FD vs SWP Post-Tax');
        addSheetBanner(wsFdSwp, {
            title: `Bank FD (${params.fdVsSwp.taxSlabPct}% Slab) vs. Equity SWP Post-Tax Comparison`,
            subtitle: `Tax Saved via Equity SWP: ₹${Math.round(Math.max(0, params.fdVsSwp.taxSavedWithSwpInr)).toLocaleString('en-IN')}`,
            colCount: 7,
            theme: EXCEL_THEMES.indigo,
            advisorProfile: params.advisorProfile,
        });
        addCompactAssumptionsStrip(
            wsFdSwp,
            [
                { label: 'Income Tax Slab:', value: params.fdVsSwp.taxSlabPct / 100, numFmt: '0.0%', editable: true },
                { label: 'Effective (+4% Cess):', value: { formula: 'B4*1.04', result: (params.fdVsSwp.taxSlabPct / 100) * 1.04 }, numFmt: pctFmt, editable: false },
                { label: 'FD Rate (Annual):', value: params.fdVsSwp.fdRatePct / 100, numFmt: pctFmt, editable: true },
            ],
            7
        );

        const fdColumns: ExcelTableColumn[] = [
            { header: 'Year', key: 'year', width: 9, align: 'center', numFmt: '0' },
            { header: 'Annual Withdrawal (₹)', key: 'wd', width: 22, align: 'right', numFmt: currFmt },
            { header: `Bank FD Balance After ${params.fdVsSwp.taxSlabPct}% Slab Tax (₹)`, key: 'fdBal', width: 30, align: 'right', numFmt: currFmt },
            { header: 'Bank FD Annual Tax (₹)', key: 'fdTax', width: 22, align: 'right', numFmt: currFmt },
            { header: 'Equity SWP Balance After LTCG (₹)', key: 'swpBal', width: 30, align: 'right', numFmt: currFmt },
            { header: 'Equity SWP Annual LTCG Tax (₹)', key: 'swpTax', width: 26, align: 'right', numFmt: currFmt },
            { header: 'Annual Tax Saved by SWP (₹)', key: 'taxSaved', width: 25, align: 'right', numFmt: currFmt },
        ];
        const fdRows: ExcelCellValue[][] = params.fdVsSwp.schedule.map((row, idx) => {
            const r = fdFirstRow + idx;
            return [
                row.year,
                row.annualWithdrawalInr,
                row.fdEndInr,
                row.fdAnnualTaxInr,
                row.swpEndInr,
                row.swpAnnualTaxInr,
                { formula: `D${r}-F${r}`, result: Math.round(row.fdAnnualTaxInr - row.swpAnnualTaxInr) },
            ];
        });
        const fdTotalRow: ExcelCellValue[] | undefined = fdRows.length > 0
            ? [
                'TOTAL',
                { formula: `SUM(B${fdFirstRow}:B${fdLastRow})` },
                { formula: `C${fdLastRow}` },
                { formula: `SUM(D${fdFirstRow}:D${fdLastRow})` },
                { formula: `E${fdLastRow}` },
                { formula: `SUM(F${fdFirstRow}:F${fdLastRow})` },
                { formula: `SUM(G${fdFirstRow}:G${fdLastRow})` },
            ]
            : undefined;

        addStyledDataTable(wsFdSwp, {
            columns: fdColumns,
            rows: fdRows,
            totalRow: fdTotalRow,
            theme: EXCEL_THEMES.indigo,
            cellStyler: (_rowIdx, colIdx, _val, cell) => {
                if (colIdx === 3) {
                    cell.font = { name: 'Calibri', size: 9.5, color: { argb: EXCEL_COLORS.rose700 } };
                }
                if (colIdx === 4 || colIdx === 6) {
                    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: EXCEL_COLORS.emerald700 } };
                }
            },
        });
        if (fdRows.length > 1) {
            addDataBarFormatting(wsFdSwp, `E${fdFirstRow}:E${fdLastRow}`, 1);
        }
    }
}
