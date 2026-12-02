import type { FdVsSwpResult } from '../engines/FdVsSwpEngine.ts';
import type { ParsedFundScheme, PortfolioFeeSummary } from '../engines/CheckupTypes.ts';
import type { TaxHarvestPlanResult } from '../engines/TaxHarvestLotEngine.ts';
import type { ThreeBucketPlanResult } from '../engines/ThreeBucketEngine.ts';
import type { AdvisorProfile } from './PdfExportController.ts';
import {
    EXCEL_COLORS,
    EXCEL_THEMES,
    addDisclosureFooter,
    addExecutiveBrandHeader,
    addKpiStrip,
    addSheetBanner,
    addStyledDataTable,
    addSummaryTableSection,
    configureWorksheetPrintAndView,
    createBrandedWorkbook,
    downloadWorkbookBlob,
    loadExcelJS,
    type ExcelCellValue,
    type ExcelKpiCard,
    type ExcelSummaryRow,
    type ExcelTableColumn,
} from '../helpers/ExcelWorkbookDesigner.ts';

export interface CheckupWorkbookParams {
    summary: PortfolioFeeSummary;
    schemes: ReadonlyArray<ParsedFundScheme>;
    taxPlan: TaxHarvestPlanResult;
    threeBucket: ThreeBucketPlanResult;
    fdVsSwp?: FdVsSwpResult;
    advisorProfile?: AdvisorProfile | null;
    clientName?: string;
}

/**
 * Builds the styled 6-sheet ExcelJS workbook for /portfolio-checkup.
 * Exported as a pure async helper so it can be unit-tested in Node without DOM dependencies.
 */
export async function buildCheckupWorkbook(params: CheckupWorkbookParams) {
    const ExcelJSRef = await loadExcelJS();
    const currFmt = '₹#,##,##0';
    const generatedDate = new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });

    const wb = createBrandedWorkbook(
        ExcelJSRef,
        'Portfolio, Tax & 3-Bucket Checkup Pack',
        'CA-Ready Mutual Fund Fee, FIFO LTCG & Retirement Bucket Workbook'
    );

    // ------------------------------------------------------------------
    // Sheet 1: Summary & Executive Overview
    // ------------------------------------------------------------------
    const wsSummary = wb.addWorksheet('Summary');
    configureWorksheetPrintAndView(wsSummary, {
        tabColorHex: EXCEL_THEMES.emerald.tabColor,
        freezeRow: 0,
        showGridLines: false,
        landscape: true,
    });
    wsSummary.getColumn(1).width = 46;
    wsSummary.getColumn(2).width = 24;
    wsSummary.getColumn(3).width = 24;
    wsSummary.getColumn(4).width = 28;

    addExecutiveBrandHeader(wb, wsSummary, {
        title: 'Portfolio, Tax & 3-Bucket Checkup Pack',
        subtitle: 'Fee Audit  •  Oldest-Shares-First (FIFO) Tax Plan  •  Retirement Crash Cushion',
        metaLine: `Generated: ${generatedDate}  •  100% Browser-Computed (Zero File Uploads, Zero Data Stored)`,
        colCount: 4,
        theme: EXCEL_THEMES.emerald,
        advisorProfile: params.advisorProfile,
        clientName: params.clientName,
    });

    const kpiCards: ExcelKpiCard[] = [
        {
            label: 'Total Portfolio Value',
            value: params.summary.totalCorpusInr,
            numFmt: currFmt,
            tone: 'slate',
            note: `Invested: ₹${Math.round(params.summary.totalInvestedInr).toLocaleString('en-IN')}`,
        },
        {
            label: 'Extra Annual Fee (Regular)',
            value: params.summary.annualExtraFeeInr,
            numFmt: currFmt,
            tone: params.summary.annualExtraFeeInr > 0 ? 'rose' : 'emerald',
            note: `10Y Impact: ₹${Math.round(params.summary.tenYearFeeImpactInr).toLocaleString('en-IN')}`,
        },
        {
            label: 'Indicative Tax Saved',
            value: params.taxPlan.indicativeTaxSavedInr,
            numFmt: currFmt,
            tone: 'emerald',
            note: `Profit Reset: ₹${Math.round(params.taxPlan.recommendedHarvestedGainInr).toLocaleString('en-IN')}`,
        },
        {
            label: 'Crash Plan Survival',
            value: params.threeBucket.survivedYears,
            numFmt: '0" yrs"',
            tone: 'amber',
            note: `Extra Preserved: ₹${Math.round(params.threeBucket.crashProtectionGainInr).toLocaleString('en-IN')}`,
        },
    ];
    addKpiStrip(wsSummary, kpiCards, 4);

    // Section 1: Portfolio Fee & Growth Check
    const feeRows: ExcelSummaryRow[] = [
        { label: 'Total Portfolio Value', value: params.summary.totalCorpusInr, numFmt: currFmt, note: 'Combined current market valuation' },
        { label: 'Total Invested Cost', value: params.summary.totalInvestedInr, numFmt: currFmt, note: 'Aggregate cost basis across folios' },
        { label: 'Total Built-Up Profit', value: params.summary.totalProfitInr, numFmt: currFmt, note: 'Unrealized capital gains', highlight: params.summary.totalProfitInr >= 0 ? 'positive' : 'warning' },
        { label: 'Money in Higher-Fee Regular Funds', value: params.summary.regularCorpusInr, numFmt: currFmt, note: 'Corpus carrying embedded distributor trail commission', highlight: params.summary.regularCorpusInr > 0 ? 'warning' : 'none' },
        { label: 'Extra Annual Fund Charges (Regular)', value: params.summary.annualExtraFeeInr, numFmt: currFmt, note: 'Estimated annual TER drag vs. Direct plans', highlight: params.summary.annualExtraFeeInr > 0 ? 'warning' : 'positive' },
        { label: '10-Year Compounded Extra Fee Impact', value: params.summary.tenYearFeeImpactInr, numFmt: currFmt, note: 'Compounded wealth foregone over 10 years', highlight: params.summary.tenYearFeeImpactInr > 0 ? 'warning' : 'none' },
        {
            label: 'Actual Yearly Growth Rate (XIRR)',
            value: params.summary.portfolioXirrPct !== null ? Number(params.summary.portfolioXirrPct.toFixed(2)) : 'Add purchase dates to calculate',
            numFmt: params.summary.portfolioXirrPct !== null ? '0.00"%"' : undefined,
            note: 'Money-weighted annualized portfolio return',
        },
    ];
    addSummaryTableSection(wsSummary, {
        title: '1. Portfolio Fee & Actual Growth Check',
        rightTag: `${params.schemes.length} SCHEMES AUDITED`,
        headers: ['Portfolio Metric', 'Value', 'Audit Notes'],
        rows: feeRows,
        colCount: 4,
        theme: EXCEL_THEMES.emerald,
    });

    // Section 2: Yearly Tax-Free Profit Limit Analysis
    const taxRows: ExcelSummaryRow[] = [
        { label: 'Built-Up Long-Term Equity Gains (>12M)', value: params.taxPlan.totalEmbeddedLtcgInr, numFmt: currFmt, note: 'Eligible long-term equity capital gains' },
        { label: 'Tax-Free Profit Already Booked This FY', value: params.taxPlan.alreadyBookedLtcgInr, numFmt: currFmt, note: 'Utilized portion of ₹1.25L annual limit' },
        { label: 'Yearly Tax-Free Profit Limit Used', value: params.taxPlan.recommendedHarvestedGainInr, numFmt: currFmt, note: 'Recommended oldest-shares-first (FIFO) gain reset' },
        { label: 'Indicative Tax Saved via Profit Reset (12.5% + 4% cess / 13.0% total)', value: params.taxPlan.indicativeTaxSavedInr, numFmt: currFmt, note: 'Future LTCG tax shielded permanently', highlight: 'positive' },
    ];
    addSummaryTableSection(wsSummary, {
        title: '2. Yearly Tax-Free Profit Limit Analysis',
        rightTag: 'SECTION 198, INCOME-TAX ACT, 2025 (FORMERLY SEC 112A)',
        headers: ['Tax Harvesting Metric', 'Amount', 'Statutory Basis'],
        rows: taxRows,
        colCount: 4,
        theme: EXCEL_THEMES.indigo,
    });

    if (params.taxPlan.ownerBreakdown.length > 1) {
        const ownerRows: ExcelSummaryRow[] = params.taxPlan.ownerBreakdown.map((o) => ({
            label: `${o.ownerLabel} (Limit: ₹${o.limitInr.toLocaleString('en-IN')})`,
            value: o.harvestedGainInr,
            numFmt: currFmt,
            note: 'Individual PAN ₹1.25L exemption utilized',
            highlight: 'positive',
        }));
        addSummaryTableSection(wsSummary, {
            title: 'Multi-PAN Household Exemption Allocation',
            rightTag: `${params.taxPlan.ownerBreakdown.length} FAMILY MEMBERS`,
            headers: ['Family Member / PAN', 'Tax-Free Profit Used (₹)', 'Exemption Scope'],
            rows: ownerRows,
            colCount: 4,
            theme: EXCEL_THEMES.indigo,
        });
    }

    // Section 3: 3-Year Market Crash Safety Plan
    const bucketRows: ExcelSummaryRow[] = [
        { label: 'Bucket 1: Safe Cash Cushion', value: params.threeBucket.bucket1InitialInr, numFmt: currFmt, note: '36 months of withdrawals shielded from market crashes' },
        { label: 'Bucket 2: Years 4–7 Stability Bridge', value: params.threeBucket.bucket2InitialInr, numFmt: currFmt, note: 'Conservative debt / hybrid buffer' },
        { label: 'Bucket 3: Year 8+ Equity Growth Engine', value: params.threeBucket.bucket3InitialInr, numFmt: currFmt, note: 'Long-term equity compounding sleeve' },
        { label: 'Years Portfolio Sustained', value: params.threeBucket.survivedYears, numFmt: '0" yrs"', note: 'Full withdrawal durability under stress test' },
        { label: 'Extra Wealth Preserved vs. 100% Equity During Crash', value: params.threeBucket.crashProtectionGainInr, numFmt: currFmt, note: 'Sequence-of-returns crash shield alpha', highlight: params.threeBucket.crashProtectionGainInr >= 0 ? 'positive' : 'none' },
    ];
    addSummaryTableSection(wsSummary, {
        title: '3. 3-Year Market Crash Safety Plan',
        rightTag: '3-BUCKET RETIREMENT ENGINE',
        headers: ['Bucket Strategy Metric', 'Allocation / Value', 'Strategy Role'],
        rows: bucketRows,
        colCount: 4,
        theme: EXCEL_THEMES.amber,
    });

    // Section 4: Bank FD vs. Equity SWP Post-Tax
    if (params.fdVsSwp) {
        const taxSavedSwp = Math.max(0, params.fdVsSwp.taxSavedWithSwpInr);
        const fdSwpRows: ExcelSummaryRow[] = [
            { label: 'Bank FD Ending Balance', value: params.fdVsSwp.fdEndingCorpusInr, numFmt: currFmt, note: `After annual ${params.fdVsSwp.taxSlabPct}% slab + 4% cess tax`, highlight: 'warning' },
            { label: 'Equity SWP Ending Balance', value: params.fdVsSwp.swpEndingCorpusInr, numFmt: currFmt, note: 'After ₹1.25L annual LTCG exemption', highlight: 'positive' },
            { label: 'Total Tax Saved via Equity SWP', value: taxSavedSwp, numFmt: currFmt, note: 'Cumulative post-tax cashflow advantage', highlight: 'total' },
        ];
        addSummaryTableSection(wsSummary, {
            title: `4. Bank FD (${params.fdVsSwp.taxSlabPct}% Slab) vs. Equity SWP Post-Tax`,
            rightTag: 'POST-TAX INCOME COMPARISON',
            headers: ['Comparison Metric', 'Amount (₹)', 'Tax Treatment'],
            rows: fdSwpRows,
            colCount: 4,
            theme: EXCEL_THEMES.indigo,
        });
    }

    addDisclosureFooter(
        wsSummary,
        [
            'Disclosure: Indicative planning model only—not personalized tax or investment advice. Verify with your CA before transacting.',
            'Generated privately (zero-upload) via sipswpcalculator.com/portfolio-checkup',
        ],
        4
    );

    // ------------------------------------------------------------------
    // Sheet 2: Fund Fee Checkup
    // ------------------------------------------------------------------
    const wsSchemes = wb.addWorksheet('Fund Fee Checkup');
    addSheetBanner(wsSchemes, {
        title: 'Fund Fee & Actual Yearly Growth Checkup',
        subtitle: `${params.schemes.length} Schemes Audited  •  Direct vs. Regular Expense Drag`,
        colCount: 10,
        theme: EXCEL_THEMES.emerald,
        advisorProfile: params.advisorProfile,
    });

    const schemeColumns: ExcelTableColumn[] = [
        { header: 'Family Member / PAN', key: 'owner', width: 20, align: 'left' },
        { header: 'Mutual Fund Scheme', key: 'scheme', width: 42, align: 'left' },
        { header: 'Folio', key: 'folio', width: 16, align: 'left' },
        { header: 'Plan Type', key: 'plan', width: 21, align: 'center' },
        { header: 'Asset Type', key: 'asset', width: 12, align: 'center' },
        { header: 'Invested Cost (₹)', key: 'cost', width: 18, align: 'right', numFmt: currFmt },
        { header: 'Current Value (₹)', key: 'value', width: 18, align: 'right', numFmt: currFmt },
        { header: 'Actual Yearly Growth (%)', key: 'xirr', width: 22, align: 'right', numFmt: '0.0"%"' },
        { header: 'Extra Annual Fee (₹/yr)', key: 'annualFee', width: 22, align: 'right', numFmt: currFmt },
        { header: '10Y Compounded Fee Drag (₹)', key: 'dragFee', width: 26, align: 'right', numFmt: currFmt },
    ];
    const schemeRows: ExcelCellValue[][] = params.schemes.map((s) => [
        s.ownerLabel || 'Primary Holder',
        s.fundName,
        s.folio,
        s.plan === 'regular' ? 'Regular (Higher Fee)' : 'Direct (Low Fee)',
        s.category.toUpperCase(),
        s.investedCost,
        s.currentValue,
        s.xirrPct !== null ? Number(s.xirrPct.toFixed(1)) : 'N/A',
        s.annualExtraFeeInr,
        s.horizonExtraFeeInr,
    ]);
    const schemeLastRow = 4 + schemeRows.length;
    const schemeTotalRow: ExcelCellValue[] | undefined = schemeRows.length > 0
        ? [
            'TOTAL',
            `${schemeRows.length} Schemes`,
            '',
            '',
            '',
            { formula: `SUM(F5:F${schemeLastRow})` },
            { formula: `SUM(G5:G${schemeLastRow})` },
            '',
            { formula: `SUM(I5:I${schemeLastRow})` },
            { formula: `SUM(J5:J${schemeLastRow})` },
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
            if ((colIdx === 8 || colIdx === 9) && typeof val === 'number' && val > 0) {
                cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: EXCEL_COLORS.rose700 } };
            }
        },
    });

    // ------------------------------------------------------------------
    // Sheet 3: Tax-Free Switch Plan (Oldest Shares First / FIFO)
    // ------------------------------------------------------------------
    const wsTax = wb.addWorksheet('Tax-Free Switch Plan');
    addSheetBanner(wsTax, {
        title: 'Oldest-Shares-First (FIFO) Tax-Free Switch Action Plan',
        subtitle: 'Section 198, Income-tax Act, 2025 (₹1.25L Annual Exemption)',
        colCount: 10,
        theme: EXCEL_THEMES.indigo,
        advisorProfile: params.advisorProfile,
    });

    const taxColumns: ExcelTableColumn[] = [
        { header: 'Family Member / PAN', key: 'owner', width: 20, align: 'left' },
        { header: 'Mutual Fund Scheme', key: 'scheme', width: 40, align: 'left' },
        { header: 'Folio', key: 'folio', width: 15, align: 'left' },
        { header: 'Purchase Date (Oldest First)', key: 'date', width: 24, align: 'center' },
        { header: 'Days Held', key: 'days', width: 12, align: 'center', numFmt: '0' },
        { header: 'Units to Switch', key: 'units', width: 16, align: 'right', numFmt: '#,##0.000' },
        { header: 'Switch Value (₹)', key: 'switchVal', width: 18, align: 'right', numFmt: currFmt },
        { header: 'Tax-Free Profit Booked (₹)', key: 'gain', width: 24, align: 'right', numFmt: currFmt },
        { header: 'Indicative Tax Saved (₹)', key: 'saved', width: 22, align: 'right', numFmt: currFmt },
        { header: 'Exit-Load Caution (<380 Days)', key: 'caution', width: 26, align: 'center' },
    ];
    const taxSheetRows: ExcelCellValue[][] = params.taxPlan.recommendations.map((rec) => [
        rec.ownerLabel,
        rec.fundName,
        rec.folio,
        rec.purchaseDate,
        rec.holdingDays,
        rec.switchUnits,
        rec.switchAmountInr,
        rec.harvestedGainInr,
        rec.taxSavedInr,
        rec.nearExitLoadRisk ? 'Check exit load window' : 'OK (>12 months)',
    ]);
    const taxLastRow = 4 + taxSheetRows.length;
    const taxTotalRow: ExcelCellValue[] | undefined = taxSheetRows.length > 0
        ? [
            'TOTAL',
            `${taxSheetRows.length} Recommended Switches`,
            '',
            '',
            '',
            '',
            { formula: `SUM(G5:G${taxLastRow})` },
            { formula: `SUM(H5:H${taxLastRow})` },
            { formula: `SUM(I5:I${taxLastRow})` },
            '',
        ]
        : undefined;

    addStyledDataTable(wsTax, {
        columns: taxColumns,
        rows: taxSheetRows,
        totalRow: taxTotalRow,
        theme: EXCEL_THEMES.indigo,
        cellStyler: (_rowIdx, colIdx, val, cell) => {
            if (colIdx === 8 && typeof val === 'number' && val > 0) {
                cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: EXCEL_COLORS.emerald700 } };
            }
            if (colIdx === 9 && typeof val === 'string') {
                const isWarn = val.startsWith('Check');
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

    // ------------------------------------------------------------------
    // Sheet 4: Oldest Shares First Lots (Complete FIFO Ledger)
    // ------------------------------------------------------------------
    const wsLots = wb.addWorksheet('Oldest Shares First Lots');
    addSheetBanner(wsLots, {
        title: 'Complete Oldest-Shares-First (FIFO) Purchase Lots Ledger',
        subtitle: `${params.taxPlan.allLots.length} Active Unit Lots`,
        colCount: 10,
        theme: EXCEL_THEMES.indigo,
        advisorProfile: params.advisorProfile,
    });

    const lotColumns: ExcelTableColumn[] = [
        { header: 'Family Member / PAN', key: 'owner', width: 20, align: 'left' },
        { header: 'Fund Name', key: 'fund', width: 38, align: 'left' },
        { header: 'Purchase Date', key: 'date', width: 15, align: 'center' },
        { header: 'Category', key: 'cat', width: 12, align: 'center' },
        { header: 'Days Held', key: 'days', width: 12, align: 'center', numFmt: '0' },
        { header: 'Tax Type', key: 'taxType', width: 20, align: 'center' },
        { header: 'Units', key: 'units', width: 14, align: 'right', numFmt: '#,##0.000' },
        { header: 'Cost Value (₹)', key: 'cost', width: 18, align: 'right', numFmt: currFmt },
        { header: 'Current Value (₹)', key: 'curr', width: 18, align: 'right', numFmt: currFmt },
        { header: 'Profit / Loss (₹)', key: 'gain', width: 18, align: 'right', numFmt: currFmt },
    ];
    const lotRows: ExcelCellValue[][] = params.taxPlan.allLots.map((l) => [
        l.ownerLabel || 'Primary Holder',
        l.fundName,
        l.purchaseDate,
        l.category.toUpperCase(),
        l.holdingDays,
        l.isLongTerm ? 'Long-Term (>12M)' : 'Short-Term (<=12M)',
        l.units,
        l.costValue,
        l.currentValue,
        l.gainInr,
    ]);
    const lotLastRow = 4 + lotRows.length;
    const lotTotalRow: ExcelCellValue[] | undefined = lotRows.length > 0
        ? [
            'TOTAL',
            `${lotRows.length} Lots`,
            '',
            '',
            '',
            '',
            '',
            { formula: `SUM(H5:H${lotLastRow})` },
            { formula: `SUM(I5:I${lotLastRow})` },
            { formula: `SUM(J5:J${lotLastRow})` },
        ]
        : undefined;

    addStyledDataTable(wsLots, {
        columns: lotColumns,
        rows: lotRows,
        totalRow: lotTotalRow,
        theme: EXCEL_THEMES.indigo,
        cellStyler: (_rowIdx, colIdx, val, cell) => {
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
            if (colIdx === 9 && typeof val === 'number') {
                cell.font = {
                    name: 'Calibri',
                    size: 9.5,
                    bold: true,
                    color: { argb: val >= 0 ? EXCEL_COLORS.emerald700 : EXCEL_COLORS.rose700 },
                };
            }
        },
    });

    // ------------------------------------------------------------------
    // Sheet 5: 3-Year Crash Safety Plan
    // ------------------------------------------------------------------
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
        { header: 'Equity Return (%)', key: 'ret', width: 18, align: 'right', numFmt: '0.0"%"' },
        { header: 'Rule Action', key: 'note', width: 46, align: 'left' },
    ];
    const bucketSheetRows: ExcelCellValue[][] = params.threeBucket.schedule.map((row) => [
        row.year,
        row.annualWithdrawalInr,
        row.bucket1EndInr,
        row.bucket2EndInr,
        row.bucket3EndInr,
        row.totalPortfolioEndInr,
        Number(row.equityReturnAppliedPct.toFixed(1)),
        row.actionNote,
    ]);
    const bucketLastRow = 4 + bucketSheetRows.length;
    const bucketTotalRow: ExcelCellValue[] | undefined = bucketSheetRows.length > 0
        ? [
            'TOTAL',
            { formula: `SUM(B5:B${bucketLastRow})` },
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

    // ------------------------------------------------------------------
    // Sheet 6: Bank FD vs. Equity SWP Post-Tax Comparison
    // ------------------------------------------------------------------
    if (params.fdVsSwp) {
        const wsFdSwp = wb.addWorksheet('FD vs SWP Post-Tax');
        addSheetBanner(wsFdSwp, {
            title: `Bank FD (${params.fdVsSwp.taxSlabPct}% Slab) vs. Equity SWP Post-Tax Comparison`,
            subtitle: `Tax Saved via Equity SWP: ₹${Math.round(Math.max(0, params.fdVsSwp.taxSavedWithSwpInr)).toLocaleString('en-IN')}`,
            colCount: 6,
            theme: EXCEL_THEMES.indigo,
            advisorProfile: params.advisorProfile,
        });

        const fdColumns: ExcelTableColumn[] = [
            { header: 'Year', key: 'year', width: 9, align: 'center', numFmt: '0' },
            { header: 'Annual Withdrawal (₹)', key: 'wd', width: 22, align: 'right', numFmt: currFmt },
            { header: `Bank FD Balance After ${params.fdVsSwp.taxSlabPct}% Slab Tax (₹)`, key: 'fdBal', width: 32, align: 'right', numFmt: currFmt },
            { header: 'Bank FD Annual Tax (₹)', key: 'fdTax', width: 22, align: 'right', numFmt: currFmt },
            { header: 'Equity SWP Balance After LTCG (₹)', key: 'swpBal', width: 30, align: 'right', numFmt: currFmt },
            { header: 'Equity SWP Annual LTCG Tax (₹)', key: 'swpTax', width: 28, align: 'right', numFmt: currFmt },
        ];
        const fdRows: ExcelCellValue[][] = params.fdVsSwp.schedule.map((row) => [
            row.year,
            row.annualWithdrawalInr,
            row.fdEndInr,
            row.fdAnnualTaxInr,
            row.swpEndInr,
            row.swpAnnualTaxInr,
        ]);
        const fdLastRow = 4 + fdRows.length;
        const fdTotalRow: ExcelCellValue[] | undefined = fdRows.length > 0
            ? [
                'TOTAL',
                { formula: `SUM(B5:B${fdLastRow})` },
                { formula: `C${fdLastRow}` },
                { formula: `SUM(D5:D${fdLastRow})` },
                { formula: `E${fdLastRow}` },
                { formula: `SUM(F5:F${fdLastRow})` },
            ]
            : undefined;

        addStyledDataTable(wsFdSwp, {
            columns: fdColumns,
            rows: fdRows,
            totalRow: fdTotalRow,
            theme: EXCEL_THEMES.indigo,
            cellStyler: (_rowIdx, colIdx, val, cell) => {
                if (colIdx === 3 && typeof val === 'number' && val > 0) {
                    cell.font = { name: 'Calibri', size: 9.5, color: { argb: EXCEL_COLORS.rose700 } };
                }
                if (colIdx === 4 && typeof val === 'number' && val > 0) {
                    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: EXCEL_COLORS.emerald700 } };
                }
            },
        });
    }

    return wb;
}

/**
 * Lazy-loaded ExcelJS (.xlsx) workbook generator for the 4 free Portfolio Checkup tools.
 */
export class CheckupExcelExporter {
    public static async downloadWorkbook(params: CheckupWorkbookParams): Promise<void> {
        const clientEl = typeof document !== 'undefined'
            ? (document.getElementById('studio-client-name') as HTMLInputElement | null)
            : null;
        const clientName = params.clientName ?? (clientEl?.value.trim() || undefined);

        const wb = await buildCheckupWorkbook({
            ...params,
            clientName,
        });

        const dateStr = new Date().toISOString().slice(0, 10);
        await downloadWorkbookBlob(wb, `Portfolio_Fee_Tax_Checkup_${dateStr}.xlsx`);
        const { AnalyticsService } = await import('../AnalyticsLogger.ts');
        AnalyticsService.sendFunnelEvent('checkup_tax_excel');
    }
}
