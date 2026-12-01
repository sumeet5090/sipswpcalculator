import type { ParsedFundScheme, PortfolioFeeSummary } from '../engines/CheckupTypes.ts';
import type { TaxHarvestPlanResult } from '../engines/TaxHarvestLotEngine.ts';
import type { ThreeBucketPlanResult } from '../engines/ThreeBucketEngine.ts';

/**
 * Lazy-loaded SheetJS (.xlsx) workbook generator for the 4 free Portfolio Checkup tools.
 */
export class CheckupExcelExporter {
    public static async downloadWorkbook(params: {
        summary: PortfolioFeeSummary;
        schemes: ReadonlyArray<ParsedFundScheme>;
        taxPlan: TaxHarvestPlanResult;
        threeBucket: ThreeBucketPlanResult;
    }): Promise<void> {
        const XLSX = await import('xlsx');
        const wb = XLSX.utils.book_new();
        const currFmt = '₹#,##,##0';

        // Sheet 1: Summary & Indicative Overview
        const summaryAoA: (string | number)[][] = [
            ['SIP + SWP Calculator — Portfolio, Tax & 3-Bucket Checkup Pack'],
            ['Generated Date', new Date().toLocaleDateString('en-IN')],
            ['Privacy Guarantee', '100% Browser-Computed (Zero File Uploads, Zero Data Stored)'],
            [],
            ['Metric', 'Value'],
            ['Total Portfolio Value', params.summary.totalCorpusInr],
            ['Total Invested Cost', params.summary.totalInvestedInr],
            ['Total Built-Up Profit', params.summary.totalProfitInr],
            ['Money in Higher-Fee Regular Funds', params.summary.regularCorpusInr],
            ['Extra Annual Fund Charges (Regular)', params.summary.annualExtraFeeInr],
            ['10-Year Compounded Extra Fee Impact', params.summary.tenYearFeeImpactInr],
            ['Actual Yearly Growth Rate', params.summary.portfolioXirrPct !== null ? `${params.summary.portfolioXirrPct.toFixed(1)}%` : 'Add purchase dates to calculate'],
            [],
            ['Yearly Tax-Free Profit Limit Analysis (Section 198, Income-tax Act, 2025 / formerly Section 112A)'],
            ['Built-Up Long-Term Equity Gains (>12M)', params.taxPlan.totalEmbeddedLtcgInr],
            ['Tax-Free Profit Already Booked This FY', params.taxPlan.alreadyBookedLtcgInr],
            ['Yearly Tax-Free Profit Limit Used', params.taxPlan.recommendedHarvestedGainInr],
            ['Indicative Tax Saved via Profit Reset (12.5% + 4% cess / 13.0% total)', params.taxPlan.indicativeTaxSavedInr],
            [],
            ['3-Year Market Crash Safety Plan'],
            ['Bucket 1: Safe Cash Cushion', params.threeBucket.bucket1InitialInr],
            ['Bucket 2: Years 4-7 Stability Bridge', params.threeBucket.bucket2InitialInr],
            ['Bucket 3: Year 8+ Equity Growth Engine', params.threeBucket.bucket3InitialInr],
            ['Years Portfolio Sustained', params.threeBucket.survivedYears],
            ['Extra Wealth Preserved vs. 100% Equity During Crash', params.threeBucket.crashProtectionGainInr],
            [],
            ['Disclosure: Indicative planning model only—not personalized tax or investment advice. Verify with your CA before transacting.'],
        ];

        const wsSummary = XLSX.utils.aoa_to_sheet(summaryAoA);
        wsSummary['!cols'] = [{ wch: 52 }, { wch: 24 }];
        const summaryMoneyRows = [6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 21, 22, 23, 25];
        summaryMoneyRows.forEach((rowIdx) => {
            const cell = wsSummary[`B${rowIdx}`];
            if (cell && typeof cell.v === 'number') cell.z = currFmt;
        });
        XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

        // Sheet 2: Scheme Fee & Growth Check
        const schemeHeaders = [
            'Mutual Fund Scheme',
            'Folio',
            'Plan Type',
            'Asset Type',
            'Invested Cost (₹)',
            'Current Value (₹)',
            'Actual Yearly Growth (%)',
            'Extra Annual Fee (₹/yr)',
            '10Y Compounded Fee Drag (₹)',
        ];
        const schemeRows = params.schemes.map((s) => [
            s.fundName,
            s.folio,
            s.plan === 'regular' ? 'Regular (Higher Fee)' : 'Direct (Low Fee)',
            s.category.toUpperCase(),
            s.investedCost,
            s.currentValue,
            s.xirrPct !== null ? `${s.xirrPct.toFixed(1)}%` : 'N/A',
            s.annualExtraFeeInr,
            s.horizonExtraFeeInr,
        ]);
        const wsSchemes = XLSX.utils.aoa_to_sheet([schemeHeaders, ...schemeRows]);
        wsSchemes['!cols'] = [
            { wch: 42 }, { wch: 16 }, { wch: 20 }, { wch: 12 },
            { wch: 18 }, { wch: 18 }, { wch: 22 }, { wch: 22 }, { wch: 24 },
        ];
        for (let r = 2; r <= schemeRows.length + 1; r++) {
            ['E', 'F', 'H', 'I'].forEach((col) => {
                const c = wsSchemes[`${col}${r}`];
                if (c && typeof c.v === 'number') c.z = currFmt;
            });
        }
        XLSX.utils.book_append_sheet(wb, wsSchemes, 'Fund Fee Checkup');

        // Sheet 3: Oldest-Shares-First (FIFO) Lots & March 31 Action Plan
        const taxHeaders = [
            'Family Member / PAN',
            'Mutual Fund Scheme',
            'Folio',
            'Purchase Date (Oldest First)',
            'Days Held',
            'Units to Switch',
            'Switch Value (₹)',
            'Tax-Free Profit Booked (₹)',
            'Indicative Tax Saved (₹)',
            'Exit-Load Caution (<380 Days)',
        ];
        const taxRows = params.taxPlan.recommendations.map((rec) => [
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
        const wsTax = XLSX.utils.aoa_to_sheet([taxHeaders, ...taxRows]);
        wsTax['!cols'] = [
            { wch: 18 }, { wch: 38 }, { wch: 15 }, { wch: 24 }, { wch: 12 },
            { wch: 16 }, { wch: 16 }, { wch: 24 }, { wch: 22 }, { wch: 26 },
        ];
        for (let r = 2; r <= taxRows.length + 1; r++) {
            ['G', 'H', 'I'].forEach((col) => {
                const c = wsTax[`${col}${r}`];
                if (c && typeof c.v === 'number') c.z = currFmt;
            });
        }
        XLSX.utils.book_append_sheet(wb, wsTax, 'Tax-Free Switch Plan');

        // Sheet 4: All FIFO Lots Ledger
        const lotHeaders = [
            'Fund Name',
            'Purchase Date',
            'Category',
            'Days Held',
            'Tax Type',
            'Units',
            'Cost Value (₹)',
            'Current Value (₹)',
            'Profit / Loss (₹)',
        ];
        const lotRows = params.taxPlan.allLots.map((l) => [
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
        const wsLots = XLSX.utils.aoa_to_sheet([lotHeaders, ...lotRows]);
        wsLots['!cols'] = [
            { wch: 38 }, { wch: 14 }, { wch: 12 }, { wch: 12 },
            { wch: 20 }, { wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 16 },
        ];
        for (let r = 2; r <= lotRows.length + 1; r++) {
            ['G', 'H', 'I'].forEach((col) => {
                const c = wsLots[`${col}${r}`];
                if (c && typeof c.v === 'number') c.z = currFmt;
            });
        }
        XLSX.utils.book_append_sheet(wb, wsLots, 'Oldest Shares First Lots');

        // Sheet 5: 3-Year Market Crash Safety Plan
        const bucketHeaders = [
            'Year',
            'Annual Withdrawal (₹)',
            'Bucket 1: Safe Cash (₹)',
            'Bucket 2: Stability Debt (₹)',
            'Bucket 3: Equity Growth (₹)',
            'Total Portfolio End (₹)',
            'Equity Return (%)',
            'Rule Action',
        ];
        const bucketRows = params.threeBucket.schedule.map((row) => [
            row.year,
            row.annualWithdrawalInr,
            row.bucket1EndInr,
            row.bucket2EndInr,
            row.bucket3EndInr,
            row.totalPortfolioEndInr,
            `${row.equityReturnAppliedPct.toFixed(1)}%`,
            row.actionNote,
        ]);
        const wsBucket = XLSX.utils.aoa_to_sheet([bucketHeaders, ...bucketRows]);
        wsBucket['!cols'] = [
            { wch: 8 }, { wch: 20 }, { wch: 22 }, { wch: 24 },
            { wch: 24 }, { wch: 22 }, { wch: 16 }, { wch: 48 },
        ];
        for (let r = 2; r <= bucketRows.length + 1; r++) {
            ['B', 'C', 'D', 'E', 'F'].forEach((col) => {
                const c = wsBucket[`${col}${r}`];
                if (c && typeof c.v === 'number') c.z = currFmt;
            });
        }
        XLSX.utils.book_append_sheet(wb, wsBucket, '3-Year Crash Safety Plan');

        const dateStr = new Date().toISOString().slice(0, 10);
        XLSX.writeFile(wb, `Portfolio_Fee_Tax_Checkup_${dateStr}.xlsx`);
    }
}
