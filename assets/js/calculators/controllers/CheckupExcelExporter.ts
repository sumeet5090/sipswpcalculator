import type { FdVsSwpResult } from '../engines/FdVsSwpEngine.ts';
import type { ParsedFundScheme, PortfolioFeeSummary } from '../engines/CheckupTypes.ts';
import type { TaxHarvestPlanResult } from '../engines/TaxHarvestLotEngine.ts';
import type { ThreeBucketPlanResult } from '../engines/ThreeBucketEngine.ts';
import type { AdvisorProfile } from './PdfExportController.ts';
import { showExportLeadPrompt } from '../helpers/ExportLeadPrompt.ts';
import {
    EXCEL_THEMES,
    addDisclosureFooter,
    addExecutiveBrandHeader,
    addInteractiveGuideBanner,
    addKpiStrip,
    addSummaryTableSection,
    configureWorksheetPrintAndView,
    createBrandedWorkbook,
    downloadWorkbookBlob,
    loadExcelJS,
    type ExcelKpiCard,
    type ExcelSummaryRow,
} from '../helpers/ExcelWorkbookDesigner.ts';
import { appendCheckupDetailSheets } from '../helpers/excel/CheckupWorkbookSheets.ts';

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

    const bounds = {
        schemeFirstRow: 7,
        schemeLastRow: params.schemes.length > 0 ? 6 + params.schemes.length : 6,
        taxFirstRow: 7,
        taxLastRow: params.taxPlan.recommendations.length > 0 ? 6 + params.taxPlan.recommendations.length : 6,
        lotFirstRow: 5,
        lotLastRow: params.taxPlan.allLots.length > 0 ? 4 + params.taxPlan.allLots.length : 4,
        bucketFirstRow: 5,
        bucketLastRow: params.threeBucket.schedule.length > 0 ? 4 + params.threeBucket.schedule.length : 4,
        fdFirstRow: 7,
        fdLastRow: params.fdVsSwp && params.fdVsSwp.schedule.length > 0 ? 6 + params.fdVsSwp.schedule.length : 6,
        hasSchemes: params.schemes.length > 0,
        hasTaxRecs: params.taxPlan.recommendations.length > 0,
        hasFdSwp: Boolean(params.fdVsSwp && params.fdVsSwp.schedule.length > 0),
    };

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

    const portfolioValFormula = bounds.hasSchemes ? `SUM('Fund Fee Checkup'!G${bounds.schemeFirstRow}:G${bounds.schemeLastRow})` : '';
    const extraFeeFormula = bounds.hasSchemes ? `SUM('Fund Fee Checkup'!J${bounds.schemeFirstRow}:J${bounds.schemeLastRow})` : '';
    const taxSavedFormula = bounds.hasTaxRecs ? `SUM('Tax-Free Switch Plan'!I${bounds.taxFirstRow}:I${bounds.taxLastRow})` : '';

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
            value: bounds.hasSchemes
                ? { formula: `SUM('Fund Fee Checkup'!F${bounds.schemeFirstRow}:F${bounds.schemeLastRow})`, result: params.summary.totalInvestedInr }
                : params.summary.totalInvestedInr,
            numFmt: currFmt,
            note: 'Linked to Fund Fee Checkup total invested cost',
        },
        {
            label: 'Total Unrealised Gain',
            value: params.summary.totalProfitInr,
            numFmt: currFmt,
            note: 'Unrealised capital gains across folios',
            highlight: params.summary.totalProfitInr >= 0 ? 'positive' : 'warning',
        },
        {
            label: 'Money in Higher-Fee Regular Funds',
            value: bounds.hasSchemes
                ? { formula: `SUMIF('Fund Fee Checkup'!D${bounds.schemeFirstRow}:D${bounds.schemeLastRow},"Regular*",'Fund Fee Checkup'!G${bounds.schemeFirstRow}:G${bounds.schemeLastRow})`, result: params.summary.regularCorpusInr }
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
            value: bounds.hasSchemes
                ? { formula: `SUM('Fund Fee Checkup'!K${bounds.schemeFirstRow}:K${bounds.schemeLastRow})`, result: params.summary.tenYearFeeImpactInr }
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
            value: bounds.hasTaxRecs
                ? { formula: `SUM('Tax-Free Switch Plan'!H${bounds.taxFirstRow}:H${bounds.taxLastRow})`, result: params.taxPlan.recommendedHarvestedGainInr }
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

    if (params.fdVsSwp) {
        const taxSavedSwp = Math.max(0, params.fdVsSwp.taxSavedWithSwpInr);
        const fdSwpRows: ExcelSummaryRow[] = [
            {
                label: 'Bank FD Ending Balance',
                value: bounds.hasFdSwp
                    ? { formula: `'FD vs SWP Post-Tax'!C${bounds.fdLastRow}`, result: params.fdVsSwp.fdEndingCorpusInr }
                    : params.fdVsSwp.fdEndingCorpusInr,
                numFmt: currFmt,
                note: `After annual ${params.fdVsSwp.taxSlabPct}% slab + 4% cess tax`,
                highlight: 'warning',
            },
            {
                label: 'Equity SWP Ending Balance',
                value: bounds.hasFdSwp
                    ? { formula: `'FD vs SWP Post-Tax'!E${bounds.fdLastRow}`, result: params.fdVsSwp.swpEndingCorpusInr }
                    : params.fdVsSwp.swpEndingCorpusInr,
                numFmt: currFmt,
                note: 'After ₹1.25L annual LTCG exemption',
                highlight: 'positive',
            },
            {
                label: 'Total Tax Saved via Equity SWP',
                value: bounds.hasFdSwp
                    ? { formula: `MAX(0, SUM('FD vs SWP Post-Tax'!G${bounds.fdFirstRow}:G${bounds.fdLastRow}))`, result: taxSavedSwp }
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

    appendCheckupDetailSheets(wb, params, bounds, currFmt, pctFmt);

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
