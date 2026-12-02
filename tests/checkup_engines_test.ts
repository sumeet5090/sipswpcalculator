import assert from 'node:assert/strict';
import { XirrEngine } from '../assets/js/calculators/engines/XirrEngine.ts';
import { CasParserEngine } from '../assets/js/calculators/engines/CasParserEngine.ts';
import { TaxHarvestLotEngine } from '../assets/js/calculators/engines/TaxHarvestLotEngine.ts';
import { ThreeBucketEngine } from '../assets/js/calculators/engines/ThreeBucketEngine.ts';
import { FdVsSwpEngine } from '../assets/js/calculators/engines/FdVsSwpEngine.ts';
import { MathEngine } from '../assets/js/calculators/MathEngine.ts';
import { buildCalculatorWorkbook } from '../assets/js/calculators/helpers/CalculatorExcelBuilder.ts';
import { buildCheckupWorkbook } from '../assets/js/calculators/controllers/CheckupExcelExporter.ts';
import { loadExcelJS } from '../assets/js/calculators/helpers/ExcelWorkbookDesigner.ts';

// 1. XirrEngine Exact Compounding Check (~12.0% annualized over 2 years)
const xirr = XirrEngine.calculate([
    { date: '2024-01-01', amount: -100000 },
    { date: '2026-01-01', amount: 125440 },
]);
assert.ok(xirr !== null && Math.abs(xirr - 12.0) < 0.25, `Expected XIRR ~12.0%, got ${xirr}`);
assert.equal(XirrEngine.calculate([{ date: '2026-01-01', amount: -1000 }]), null);

// 2. CasParserEngine Multi-Folio CAMS Text Check (Regular + Direct + FIFO Redemption + Stamp Duty noise)
const sampleCasText = `
CAMS + KFintech Consolidated Account Statement
Folio No: 1234567/89
P123 - Parag Parikh Flexi Cap Fund - Regular Plan - Growth - ISIN: INF879O01019 (Advisor: ARN-123456)
10-Jan-2022 Purchase 200000.00 4000.000 50.0000 4000.000
11-Jan-2022 *** Stamp Duty *** 10.00
15-Mar-2024 Redemption (50000.00) (1000.000) 50.0000 3000.000
Closing Unit Balance: 3000.000 Total Cost Value: 150000.00
NAV on 25-Nov-2026: INR 80.00 Valuation on 25-Nov-2026: INR 240000.00

Folio No: 998877/11
N101 - UTI Nifty 50 Index Fund - Direct Plan - Growth - ISIN: INF789F01XA0 (Advisor: Direct)
01-Feb-2023 Purchase 300000.00 2000.000 150.0000 2000.000
Closing Unit Balance: 2000.000 Total Cost Value: 300000.00
NAV on 25-Nov-2026: INR 210.00 Valuation on 25-Nov-2026: INR 420000.00
`;

const parsedSchemes = CasParserEngine.parseCasText(sampleCasText, '2026-11-29');
assert.equal(parsedSchemes.length, 2, 'Should extract 2 schemes from CAS text');
assert.equal(parsedSchemes[0].plan, 'regular');
assert.equal(parsedSchemes[0].closingUnits, 3000);
assert.equal(parsedSchemes[0].currentValue, 240000);
assert.equal(parsedSchemes[0].lots.length, 1);
assert.equal(parsedSchemes[0].lots[0].units, 3000, 'FIFO redemption must leave 3000 remaining units');
assert.equal(parsedSchemes[1].plan, 'direct');
assert.equal(parsedSchemes[1].annualExtraFeeInr, 0);

const feeSummary = CasParserEngine.summarizePortfolio(parsedSchemes, '2026-11-29');
assert.equal(feeSummary.totalCorpusInr, 660000);
assert.equal(feeSummary.regularCorpusInr, 240000);
assert.ok(feeSummary.annualExtraFeeInr > 0, 'Regular portfolio must compute non-zero extra annual fee');
assert.ok(feeSummary.portfolioXirrPct !== null && feeSummary.portfolioXirrPct > 8, 'Combined XIRR should converge cleanly');

// 3. TaxHarvestLotEngine Oldest-Shares-First FIFO Limit (₹1.25L vs ₹2.50L Two-FY Split)
const singleFyPlan = TaxHarvestLotEngine.buildHarvestPlan(parsedSchemes, false, true);
assert.equal(singleFyPlan.recommendedHarvestedGainInr, 125000, 'Single FY harvest must cap at ₹1,25,000');
assert.equal(singleFyPlan.indicativeTaxSavedInr, 16250, '13.0% effective tax saved on ₹1,25,000 = ₹16,250');

const splitFyPlan = TaxHarvestLotEngine.buildHarvestPlan(parsedSchemes, true, true);
assert.equal(splitFyPlan.recommendedHarvestedGainInr, 210000, 'Two-FY split should harvest full ₹2,10,000 LTCG under ₹2.50L cap');

const partialBookedPlan = TaxHarvestLotEngine.buildHarvestPlan(parsedSchemes, false, true, 50000);
assert.equal(partialBookedPlan.recommendedHarvestedGainInr, 75000, 'Already booked ₹50k gains must leave ₹75k exemption room');

// Inline toggle Regular -> Direct
const switchedScheme = CasParserEngine.toggleSchemePlan(parsedSchemes[0], 'direct');
assert.equal(switchedScheme.annualExtraFeeInr, 0, 'Toggling plan to Direct must zero out extra annual fee');

// Partial-period CAS with Opening Unit Balance + wrapped multi-line scheme header
const wrappedCasText = `
Folio No: 771122/01
Mirae Asset Large & Midcap Fund - Direct Plan - Growth
(ISIN: INF769K01AX2) (Advisor: Direct)
Opening Unit Balance: 1,000.000
15-Jan-2026 Dividend Payout 500.00
05-Feb-2026 Purchase 50000.00 500.000 100.00 1500.000
Closing Unit Balance: 1,500.000 Total Cost Value: 130000.00
NAV on 25-Nov-2026: INR 120.00 Valuation on 25-Nov-2026: INR 180000.00
`;
const wrappedParsed = CasParserEngine.parseCasText(wrappedCasText, '2026-11-29');
assert.equal(wrappedParsed.length, 1);
assert.ok(wrappedParsed[0].fundName.includes('Mirae Asset'), 'Wrapped scheme name line lookback must succeed');
assert.equal(wrappedParsed[0].lots.length, 2, 'Opening Unit Balance must generate prior-period lot alongside Feb 2026 lot');

const wrappedTaxPlan = TaxHarvestLotEngine.buildHarvestPlan(wrappedParsed, false, true, 0);
assert.ok(wrappedTaxPlan.upcomingLongTermLots.length === 1, 'Feb 2026 lot (~297 days) must appear in upcomingLongTermLots');

// 4. ThreeBucketEngine Crash Safety Check (-35% Year-1 Market Drop)
const safeCrashPlan = ThreeBucketEngine.simulate({
    corpusInr: 7500000,
    monthlyWithdrawalInr: 25000,
    years: 20,
    inflationPct: 6,
    crashScenario: 'year1_crash',
});
assert.equal(safeCrashPlan.bucket1InitialInr, 900000, '3-Year Cash Cushion must equal ₹25,000 × 36 = ₹9,00,000 exact');
assert.equal(safeCrashPlan.monthsSafeCashCushion, 36, 'Months of safe cash cushion must equal 36 exact');
assert.equal(safeCrashPlan.equitySoldDuringCrashInr, 0, '3-Year Cash Cushion must prevent selling equity at loss in Year 1 crash');
assert.equal(safeCrashPlan.survivedYears, 20, 'Classic 4.0% SWR plan must survive all 20 years even after -35% Year-1 crash');
assert.ok(safeCrashPlan.unbufferedEquityEndInr >= 0, 'Must compute unbuffered equity baseline cleanly');

// 5. Multi-PAN Household Merge Tax-Free Exemption (Self ₹1.25L + Spouse ₹1.25L = ₹2.50L)
const selfSchemes = CasParserEngine.assignOwnerLabel(parsedSchemes, 'Self', 'self');
const spouseSchemes = CasParserEngine.assignOwnerLabel(parsedSchemes, 'Spouse', 'spouse');
const householdPlan = TaxHarvestLotEngine.buildHarvestPlan([...selfSchemes, ...spouseSchemes], false, true, 0);
assert.equal(householdPlan.ownerBreakdown.length, 2, 'Household plan must track 2 distinct family members');
assert.equal(householdPlan.recommendedHarvestedGainInr, 250000, 'Two PAN holders must unlock ₹2,50,000 combined annual tax-free limit');
assert.equal(householdPlan.indicativeTaxSavedInr, 32500, 'Combined 13.0% future cost-basis tax shelter across ₹2,50,000 must equal ₹32,500');
assert.equal(
    householdPlan.taxWithoutHarvestInr,
    22100,
    'Multi-PAN pre-harvest liability must deduct each PAN holder ₹1.25L exemption separately ((₹2.1L - ₹1.25L) × 2 × 13% = ₹22,100)'
);
assert.equal(householdPlan.taxAfterHarvestInr, 0, 'Post-harvest remaining gains per PAN (₹85k) sit completely inside future ₹1.25L exemption');

// 6. Bank FD vs. Equity SWP Post-Tax Comparison (30% Slab)
const fdVsSwp = FdVsSwpEngine.compare({
    corpusInr: 7500000,
    monthlyWithdrawalInr: 35000,
    years: 20,
    inflationPct: 6,
    fdRatePct: 7.0,
    swpRatePct: 10.5,
    taxSlabPct: 30,
});
assert.ok(fdVsSwp.taxSavedWithSwpInr > 0, 'Equity SWP must pay lower tax than 30%-slab Bank FD');
assert.ok(fdVsSwp.wealthAdvantageInr > 0, 'Equity SWP must preserve higher ending corpus than Bank FD');

const aggressiveCrashPlan = ThreeBucketEngine.simulate({
    corpusInr: 7500000,
    monthlyWithdrawalInr: 45000,
    years: 20,
    inflationPct: 6,
    crashScenario: 'year1_crash',
});
assert.equal(aggressiveCrashPlan.equitySoldDuringCrashInr, 0, 'Cash cushion still shields Year-1 crash on higher withdrawals');
assert.ok(aggressiveCrashPlan.survivedYears < 20, 'High 7.2% inflation-adjusted withdrawal after -35% crash accurately flags early depletion');

// 7. Branded & Styled ExcelJS Workbook Verification (Calculator + Checkup Studio)
const TINY_PNG_DATA_URI =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

const comboInputs = {
    sip: 25000,
    years: 10,
    rate: 12,
    stepup: 10,
    inflation: 6,
    lumpsum: 100000,
    enable_swp: true,
    swp_withdrawal: 40000,
    swp_years: 10,
    swp_rate: 8,
    swp_stepup: 5,
    corpus: 0,
};
const comboResults = MathEngine.calculate(comboInputs);
const calcWb = await buildCalculatorWorkbook({
    calcType: 'combo',
    inputs: comboInputs,
    payload: { calculator_type: 'combo', currency_symbol: '₹' },
    results: comboResults,
    advisorProfile: {
        advisorName: 'Rajesh Sharma',
        advisorFirm: 'Apex Wealth Partners',
        advisorRegNo: 'INA000012345',
        advisorContact: 'rajesh@apexwealth.in',
        logoBase64: TINY_PNG_DATA_URI,
    },
});
assert.equal(calcWb.worksheets.length, 2, 'Calculator Excel workbook must contain 2 sheets');
const calcSummaryWs = calcWb.getWorksheet('Summary & Inputs');
const calcScheduleWs = calcWb.getWorksheet('Yearly Cashflow Schedule');
assert.ok(calcSummaryWs && calcScheduleWs, 'Both calculator worksheets must exist by exact name');
assert.equal(calcSummaryWs.views[0]?.showGridLines, false, 'Summary sheet must hide raw gridlines for clean card layout');
assert.equal(calcScheduleWs.views[0]?.state, 'frozen', 'Schedule sheet must freeze header row');
assert.equal(calcScheduleWs.views[0]?.ySplit, 4, 'Schedule sheet must freeze below Row 4 table header');
assert.equal(calcWb.media.length, 1, 'Advisor PNG logo must be embedded in Excel workbook media');

const calcBuf = await calcWb.xlsx.writeBuffer();
const ExcelJSRef = await loadExcelJS();
const reloadedCalcWb = new ExcelJSRef.Workbook();
await reloadedCalcWb.xlsx.load(calcBuf);
const reloadedSchedule = reloadedCalcWb.getWorksheet('Yearly Cashflow Schedule');
assert.ok(reloadedSchedule, 'Reloaded .xlsx buffer must preserve Schedule worksheet');
assert.equal(reloadedSchedule.getRow(4).getCell(1).value, 'Year', 'Row 4 must hold table headers');
const hdrFill = reloadedSchedule.getRow(4).getCell(1).fill as { fgColor?: { argb?: string } } | undefined;
assert.equal(hdrFill?.fgColor?.argb, 'FF064E3B', 'Schedule header must retain Institutional Emerald dark fill');
const totalCellVal = reloadedSchedule.getRow(5 + comboResults.length).getCell(4).value as { formula?: string } | undefined;
assert.ok(totalCellVal?.formula?.startsWith('SUM(D5:'), 'TOTAL row must carry dynamic SUM formula starting at row 5');

// Specialized mode (EMI) must strip unused '—' and duplicate columns
const emiWb = await buildCalculatorWorkbook({
    calcType: 'emi',
    inputs: comboInputs,
    payload: { calculator_type: 'emi', currency_symbol: '₹', emi_principal: 5000000, emi_rate: 8.5, emi_years: 20 },
    results: comboResults.slice(0, 5),
});
const emiSchedule = emiWb.getWorksheet('Loan Amortization Schedule');
assert.ok(emiSchedule, 'EMI workbook must create Loan Amortization Schedule');
assert.equal(emiSchedule.columnCount, 7, 'EMI schedule must omit unused — and duplicate columns (7 clean columns)');

// 6-Sheet Checkup Studio Workbook Check
const checkupWb = await buildCheckupWorkbook({
    summary: feeSummary,
    schemes: parsedSchemes,
    taxPlan: householdPlan,
    threeBucket: safeCrashPlan,
    fdVsSwp,
    clientName: 'Aarav Mehta',
});
assert.equal(checkupWb.worksheets.length, 6, 'Checkup Studio workbook must contain all 6 sheets');
const feeWs = checkupWb.getWorksheet('Fund Fee Checkup');
assert.ok(feeWs, 'Fund Fee Checkup sheet must exist');
assert.equal(feeWs.getRow(5).getCell(4).value, 'Regular (Higher Fee)', 'First scheme plan must appear in row 5');
const regularPlanFill = feeWs.getRow(5).getCell(4).fill as { fgColor?: { argb?: string } } | undefined;
assert.equal(regularPlanFill?.fgColor?.argb, 'FFFFF1F2', 'Regular plan cell must carry soft rose highlight');
const checkupBuf = await checkupWb.xlsx.writeBuffer();
const reloadedCheckupWb = new ExcelJSRef.Workbook();
await reloadedCheckupWb.xlsx.load(checkupBuf);
assert.equal(reloadedCheckupWb.worksheets.length, 6, 'Reloaded Checkup .xlsx buffer must retain all 6 sheets');

console.log('ALL PORTFOLIO CHECKUP TS ENGINE TESTS PASSED');
