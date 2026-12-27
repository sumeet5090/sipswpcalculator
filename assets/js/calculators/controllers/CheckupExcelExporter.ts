import type { FdVsSwpResult } from '../engines/FdVsSwpEngine.ts';
import type { ParsedFundScheme, PortfolioFeeSummary } from '../engines/CheckupTypes.ts';
import type { TaxHarvestPlanResult } from '../engines/TaxHarvestLotEngine.ts';
import type { ThreeBucketPlanResult } from '../engines/ThreeBucketEngine.ts';
import type { AdvisorProfile } from './PdfExportController.ts';
import { showExportLeadPrompt } from '../helpers/ExportLeadPrompt.ts';
import {
    EXCEL_COLORS,
    EXCEL_THEMES,
    addCompactAssumptionsStrip,
    addDataBarFormatting,
    addDisclosureFooter,
    addExecutiveBrandHeader,
    addInteractiveGuideBanner,
    addKpiStrip,
    addSheetBanner,
    addStyledDataTable,
    addSummaryTableSection,
    applyListDropdown,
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
 * Builds an interactive, cross-sheet formula-driven 6-sheet ExcelJS workbench for /portfolio-checkup.
 * Exported as a pure async helper so it can be unit-tested in Node without DOM dependencies.
 */
export async function buildCheckupWorkbook(params: CheckupWorkbookParams) {
    const ExcelJSRef = await loadExcelJS();
    const currFmt = '₹#,##,##0';
    const pctFmt = '0.00%';
    const generatedDate = new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });

    const wb = createBrandedWorkbook(
        ExcelJSRef,
        'Portfolio, Tax & 3-Bucket Checkup Pack',
        'Interactive Mutual Fund Fee, FIFO LTCG & Retirement Bucket Workbook'
    );

    // Precompute exact sheet row bounds for live cross-sheet formulas
    const schemeFirstRow = 7; // Banner (1-3) + Assumptions Strip (4-5) + Header (6)
    const schemeLastRow = params.schemes.length > 0 ? 6 + params.schemes.length : 6;
    const taxFirstRow = 7;
    const taxLastRow = params.taxPlan.recommendations.length > 0 ? 6 + params.taxPlan.recommendations.length : 6;
    const lotFirstRow = 5; // Banner (1-3) + Header (4)
    const lotLastRow = params.taxPlan.allLots.length > 0 ? 4 + params.taxPlan.allLots.length : 4;
    const bucketFirstRow = 5;
    const bucketLastRow = params.threeBucket.schedule.length > 0 ? 4 + params.threeBucket.schedule.length : 4;
    const fdFirstRow = 7;
    const fdLastRow = params.fdVsSwp && params.fdVsSwp.schedule.length > 0 ? 6 + params.fdVsSwp.schedule.length : 6;

    const hasSchemes = params.schemes.length > 0;
    const hasTaxRecs = params.taxPlan.recommendations.length > 0;
    const hasFdSwp = Boolean(params.fdVsSwp && params.fdVsSwp.schedule.length > 0);

    // ------------------------------------------------------------------
    // Sheet 1: Summary & Executive Action Dashboard (Cross-Sheet Linked)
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
        subtitle: 'Interactive Fee Audit  •  FIFO Tax Switch Plan  •  Retirement Crash Cushion',
        metaLine: `Prepared: ${generatedDate}  •  sipswpcalculator.com/portfolio-checkup`,
        colCount: 4,
        theme: EXCEL_THEMES.emerald,
        advisorProfile: params.advisorProfile,
        clientName: params.clientName,
    });

    addInteractiveGuideBanner(
        wsSummary,
        'Live CA & Investor Workbench: Summary KPIs link to Sheets 2–6. Edit Gross Return, TER Gap, Tax Rate, or Switch Status dropdowns on detail tabs to model changes live.',
        4,
        EXCEL_THEMES.emerald
    );

    const portfolioValFormula = hasSchemes ? `SUM('Fund Fee Checkup'!G${schemeFirstRow}:G${schemeLastRow})` : '';
    const extraFeeFormula = hasSchemes ? `SUM('Fund Fee Checkup'!J${schemeFirstRow}:J${schemeLastRow})` : '';
    const taxSavedFormula = hasTaxRecs ? `SUM('Tax-Free Switch Plan'!I${taxFirstRow}:I${taxLastRow})` : '';

    const kpiCards: ExcelKpiCard[] = [
        {
            label: 'Total Portfolio Value',
            value: portfolioValFormula
                ? { formula: portfolioValFormula, result: params.summary.totalCorpusInr }
                : params.summary.totalCorpusInr,
            numFmt: currFmt,
            tone: 'slate',
            note: `Invested: ₹${Math.round(params.summary.totalInvestedInr).toLocaleString('en-IN')}`,
        },
        {
            label: 'Extra Annual Fee (Regular)',
            value: extraFeeFormula
                ? { formula: extraFeeFormula, result: params.summary.annualExtraFeeInr }
                : params.summary.annualExtraFeeInr,
            numFmt: currFmt,
            tone: params.summary.annualExtraFeeInr > 0 ? 'rose' : 'emerald',
            note: `10Y Impact: ₹${Math.round(params.summary.tenYearFeeImpactInr).toLocaleString('en-IN')}`,
        },
        {
            label: 'Indicative Tax Saved',
            value: taxSavedFormula
                ? { formula: taxSavedFormula, result: params.taxPlan.indicativeTaxSavedInr }
                : params.taxPlan.indicativeTaxSavedInr,
            numFmt: currFmt,
            tone: 'emerald',
            note: `Harvested Gain: ₹${Math.round(params.taxPlan.recommendedHarvestedGainInr).toLocaleString('en-IN')}`,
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

    // Section 1: Portfolio Fee & Growth Check (Cross-Sheet Linked)
    const feeRows: ExcelSummaryRow[] = [
        {
            label: 'Total Portfolio Value',
            value: portfolioValFormula
                ? { formula: portfolioValFormula, result: params.summary.totalCorpusInr }
                : params.summary.totalCorpusInr,
            numFmt: currFmt,
            note: 'Linked to Fund Fee Checkup total current value',
        },
        {
            label: 'Total Invested Cost',
            value: hasSchemes
                ? { formula: `SUM('Fund Fee Checkup'!F${schemeFirstRow}:F${schemeLastRow})`, result: params.summary.totalInvestedInr }
                : params.summary.totalInvestedInr,
            numFmt: currFmt,
            note: 'Linked to Fund Fee Checkup total invested cost',
        },
        {
            label: 'Total Unrealised Gain',
            value: params.summary.totalProfitInr, // patched to =Val-Cost right after rows render
            numFmt: currFmt,
            note: 'Unrealised capital gains across folios',
            highlight: params.summary.totalProfitInr >= 0 ? 'positive' : 'warning',
        },
        {
            label: 'Money in Higher-Fee Regular Funds',
            value: hasSchemes
                ? { formula: `SUMIF('Fund Fee Checkup'!D${schemeFirstRow}:D${schemeLastRow},"Regular*",'Fund Fee Checkup'!G${schemeFirstRow}:G${schemeLastRow})`, result: params.summary.regularCorpusInr }
                : params.summary.regularCorpusInr,
            numFmt: currFmt,
            note: 'Corpus carrying embedded distributor trail commission',
            highlight: params.summary.regularCorpusInr > 0 ? 'warning' : 'none',
        },
        {
            label: 'Extra Annual Fund Charges (Regular)',
            value: extraFeeFormula
                ? { formula: extraFeeFormula, result: params.summary.annualExtraFeeInr }
                : params.summary.annualExtraFeeInr,
            numFmt: currFmt,
            note: 'Linked to Fund Fee Checkup TER drag',
            highlight: params.summary.annualExtraFeeInr > 0 ? 'warning' : 'positive',
        },
        {
            label: '10-Year Compounded Extra Fee Impact',
            value: hasSchemes
                ? { formula: `SUM('Fund Fee Checkup'!K${schemeFirstRow}:K${schemeLastRow})`, result: params.summary.tenYearFeeImpactInr }
                : params.summary.tenYearFeeImpactInr,
            numFmt: currFmt,
            note: 'Compounded wealth foregone over projection horizon',
            highlight: params.summary.tenYearFeeImpactInr > 0 ? 'warning' : 'none',
        },
        {
            label: 'Actual Yearly Growth Rate (XIRR)',
            value: params.summary.portfolioXirrPct !== null ? Number((params.summary.portfolioXirrPct / 100).toFixed(4)) : 'Add purchase dates to calculate',
            numFmt: params.summary.portfolioXirrPct !== null ? pctFmt : undefined,
            note: 'Money-weighted annualised portfolio return',
        },
    ];
    const feeRowNums = addSummaryTableSection(wsSummary, {
        title: '1. Portfolio Fee & Actual Growth Check',
        rightTag: `${params.schemes.length} SCHEMES AUDITED`,
        headers: ['Portfolio Metric', 'Value', 'Audit Notes'],
        rows: feeRows,
        colCount: 4,
        theme: EXCEL_THEMES.emerald,
    });
    wsSummary.getCell(`B${feeRowNums[2]}`).value = {
        formula: `B${feeRowNums[0]}-B${feeRowNums[1]}`,
        result: params.summary.totalProfitInr,
    };

    // Section 2: Yearly Tax-Free Profit Limit Analysis
    const taxRows: ExcelSummaryRow[] = [
        {
            label: 'Unrealised Long-Term Equity Gains (>12M)',
            value: params.taxPlan.totalEmbeddedLtcgInr,
            numFmt: currFmt,
            note: 'Eligible long-term equity capital gains',
        },
        {
            label: 'LTCG Already Booked This FY',
            value: params.taxPlan.alreadyBookedLtcgInr,
            numFmt: currFmt,
            note: 'Utilised portion of ₹1.25L annual exemption',
        },
        {
            label: 'Yearly Tax-Free LTCG Exemption Used',
            value: hasTaxRecs
                ? { formula: `SUM('Tax-Free Switch Plan'!H${taxFirstRow}:H${taxLastRow})`, result: params.taxPlan.recommendedHarvestedGainInr }
                : params.taxPlan.recommendedHarvestedGainInr,
            numFmt: currFmt,
            note: 'Linked to Tax-Free Switch Plan FIFO recommendations',
        },
        {
            label: 'Indicative Tax Saved via LTCG Tax Harvesting (12.5% + 4% cess / 13.0% total)',
            value: taxSavedFormula
                ? { formula: taxSavedFormula, result: params.taxPlan.indicativeTaxSavedInr }
                : params.taxPlan.indicativeTaxSavedInr,
            numFmt: currFmt,
            note: 'Linked to editable LTCG rate on Tax-Free Switch Plan tab',
            highlight: 'positive',
        },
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
            note: 'Individual PAN ₹1.25L exemption utilised',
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
        { label: 'Bucket 3: Year 8+ Equity Growth', value: params.threeBucket.bucket3InitialInr, numFmt: currFmt, note: 'Long-term equity compounding sleeve' },
        { label: 'Years Portfolio Sustained', value: params.threeBucket.survivedYears, numFmt: '0" yrs"', note: 'Full withdrawal durability under stress test' },
        { label: 'Extra Wealth Preserved vs. 100% Equity During Crash', value: params.threeBucket.crashProtectionGainInr, numFmt: currFmt, note: 'Sequence-of-returns crash shield alpha', highlight: params.threeBucket.crashProtectionGainInr >= 0 ? 'positive' : 'none' },
    ];
    addSummaryTableSection(wsSummary, {
        title: '3. 3-Year Market Crash Safety Plan',
        rightTag: '3-BUCKET RETIREMENT PLAN',
        headers: ['Bucket Strategy Metric', 'Allocation / Value', 'Strategy Role'],
        rows: bucketRows,
        colCount: 4,
        theme: EXCEL_THEMES.amber,
    });

    // Section 4: Bank FD vs. Equity SWP Post-Tax (Cross-Sheet Linked)
    if (params.fdVsSwp) {
        const taxSavedSwp = Math.max(0, params.fdVsSwp.taxSavedWithSwpInr);
        const fdSwpRows: ExcelSummaryRow[] = [
            {
                label: 'Bank FD Ending Balance',
                value: hasFdSwp
                    ? { formula: `'FD vs SWP Post-Tax'!C${fdLastRow}`, result: params.fdVsSwp.fdEndingCorpusInr }
                    : params.fdVsSwp.fdEndingCorpusInr,
                numFmt: currFmt,
                note: `After annual ${params.fdVsSwp.taxSlabPct}% slab + 4% cess tax`,
                highlight: 'warning',
            },
            {
                label: 'Equity SWP Ending Balance',
                value: hasFdSwp
                    ? { formula: `'FD vs SWP Post-Tax'!E${fdLastRow}`, result: params.fdVsSwp.swpEndingCorpusInr }
                    : params.fdVsSwp.swpEndingCorpusInr,
                numFmt: currFmt,
                note: 'After ₹1.25L annual LTCG exemption',
                highlight: 'positive',
            },
            {
                label: 'Total Tax Saved via Equity SWP',
                value: hasFdSwp
                    ? { formula: `MAX(0, SUM('FD vs SWP Post-Tax'!G${fdFirstRow}:G${fdLastRow}))`, result: taxSavedSwp }
                    : taxSavedSwp,
                numFmt: currFmt,
                note: 'Cumulative post-tax cashflow advantage',
                highlight: 'total',
            },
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
            'Disclosure: Indicative planning model only—not personalised tax or investment advice. Verify with your CA before transacting.',
            'Prepared via sipswpcalculator.com/portfolio-checkup',
        ],
        4
    );

    // ------------------------------------------------------------------
    // Sheet 2: Fund Fee Checkup (Editable Assumptions + Switch Checklist)
    // ------------------------------------------------------------------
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

    // ------------------------------------------------------------------
    // Sheet 3: Tax-Free Switch Plan (Editable LTCG Rate + Action Dropdown)
    // ------------------------------------------------------------------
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

    // ------------------------------------------------------------------
    // Sheet 4: Oldest Shares First Lots (Live Gain & Gain % Formulas)
    // ------------------------------------------------------------------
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

    // ------------------------------------------------------------------
    // Sheet 6: Bank FD vs. Equity SWP Post-Tax Comparison
    // ------------------------------------------------------------------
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
        AnalyticsService.trackGa4Event('xlsx_export', {
            export_source: 'portfolio_checkup',
            calculator_type: 'portfolio_checkup',
        });
        showExportLeadPrompt({
            exportType: 'xlsx',
            calculatorType: 'portfolio_checkup',
            exportSource: 'portfolio_checkup',
        });
    }
}
