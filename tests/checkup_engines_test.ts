import assert from 'node:assert/strict';
import { XirrEngine } from '../assets/js/calculators/engines/XirrEngine.ts';
import { CasParserEngine } from '../assets/js/calculators/engines/CasParserEngine.ts';
import { BrokerReportParser } from '../assets/js/calculators/engines/BrokerReportParser.ts';
import { TaxHarvestLotEngine } from '../assets/js/calculators/engines/TaxHarvestLotEngine.ts';
import { ThreeBucketEngine } from '../assets/js/calculators/engines/ThreeBucketEngine.ts';
import { FdVsSwpEngine } from '../assets/js/calculators/engines/FdVsSwpEngine.ts';
import { MathEngine } from '../assets/js/calculators/MathEngine.ts';
import { buildCalculatorWorkbook } from '../assets/js/calculators/helpers/CalculatorExcelBuilder.ts';
import { buildCheckupWorkbook } from '../assets/js/calculators/controllers/CheckupExcelExporter.ts';
import { CurrencyFormatter } from '../assets/js/calculators/CurrencyHelper.ts';
import { loadExcelJS } from '../assets/js/calculators/helpers/ExcelWorkbookDesigner.ts';
import { AnalyticsService } from '../assets/js/calculators/AnalyticsLogger.ts';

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
assert.equal(calcWb.worksheets.length, 3, 'Calculator Excel workbook must contain 3 sheets (Summary, Schedule, What-If & Milestones)');
const calcSummaryWs = calcWb.getWorksheet('Summary & Inputs');
const calcScheduleWs = calcWb.getWorksheet('Yearly Cashflow Schedule');
const calcWhatIfWs = calcWb.getWorksheet('What-If & Milestones');
assert.ok(calcSummaryWs && calcScheduleWs && calcWhatIfWs, 'All 3 calculator worksheets must exist by exact name');
assert.equal(calcSummaryWs.views[0]?.showGridLines, false, 'Summary sheet must hide raw gridlines for clean card layout');
assert.equal(calcScheduleWs.views[0]?.state, 'frozen', 'Schedule sheet must freeze header row');
assert.equal(calcScheduleWs.views[0]?.ySplit, 4, 'Schedule sheet must freeze below Row 4 table header');
assert.equal(calcWb.media.length, 1, 'Advisor PNG logo must be embedded in Excel workbook media');

const calcBuf = await calcWb.xlsx.writeBuffer();
const ExcelJSRef = await loadExcelJS();
const reloadedCalcWb = new ExcelJSRef.Workbook();
await reloadedCalcWb.xlsx.load(calcBuf);
const reloadedSchedule = reloadedCalcWb.getWorksheet('Yearly Cashflow Schedule');
const reloadedWhatIf = reloadedCalcWb.getWorksheet('What-If & Milestones');
assert.ok(reloadedSchedule && reloadedWhatIf, 'Reloaded .xlsx buffer must preserve Schedule and What-If worksheets');
assert.equal(reloadedSchedule.getRow(4).getCell(1).value, 'Year', 'Row 4 must hold table headers');
const hdrFill = reloadedSchedule.getRow(4).getCell(1).fill as { fgColor?: { argb?: string } } | undefined;
assert.equal(hdrFill?.fgColor?.argb, 'FF064E3B', 'Schedule header must retain Institutional Emerald dark fill');
const closingFormulaVal = reloadedSchedule.getRow(5).getCell(9).value as { formula?: string } | undefined;
assert.ok(closingFormulaVal?.formula?.includes('FV('), 'Schedule Closing Balance must be a live Excel FV() formula');
const totalCellVal = reloadedSchedule.getRow(5 + comboResults.length).getCell(4).value as { formula?: string } | undefined;
assert.ok(totalCellVal?.formula?.startsWith('SUM(D5:'), 'TOTAL row must carry dynamic SUM formula starting at row 5');

// Verify What-If & Milestones formulas survive serialization
const solverCell = reloadedWhatIf.getRow(17).getCell(2).value as { formula?: string } | undefined;
assert.ok(solverCell?.formula?.includes('-PMT('), 'Goal Solver must include live -PMT() SIP formula');

// Specialized mode (EMI) must strip unused '—' and duplicate columns and provide Rate x Tenure Sensitivity
const emiWb = await buildCalculatorWorkbook({
    calcType: 'emi',
    inputs: comboInputs,
    payload: { calculator_type: 'emi', currency_symbol: '₹', emi_principal: 5000000, emi_rate: 8.5, emi_years: 20 },
    results: comboResults.slice(0, 5),
});
assert.equal(emiWb.worksheets.length, 3, 'EMI workbook must contain 3 sheets including Rate x Tenure sensitivity');
const emiSchedule = emiWb.getWorksheet('Loan Amortization Schedule');
assert.ok(emiSchedule, 'EMI workbook must create Loan Amortization Schedule');
assert.equal(emiSchedule.columnCount, 7, 'EMI schedule must omit unused — and duplicate columns (7 clean columns)');
const emiCellFormula = emiSchedule.getRow(5).getCell(3).value as { formula?: string } | undefined;
assert.ok(emiCellFormula?.formula?.includes('-PMT('), 'EMI column must use live -PMT() formula');

// Statutory mode (Gratuity) stays cleanly at 2 sheets
const gratuityWb = await buildCalculatorWorkbook({
    calcType: 'gratuity',
    inputs: comboInputs,
    payload: { calculator_type: 'gratuity', currency_symbol: '₹', gratuity_salary: 80000, gratuity_years: 10 },
    results: comboResults.slice(0, 5),
});
assert.equal(gratuityWb.worksheets.length, 2, 'Statutory Gratuity workbook stays cleanly at 2 sheets');

// 6-Sheet Interactive Checkup Studio Workbook Check
const checkupWb = await buildCheckupWorkbook({
    summary: feeSummary,
    schemes: parsedSchemes,
    taxPlan: householdPlan,
    threeBucket: safeCrashPlan,
    fdVsSwp,
    clientName: 'Aarav Mehta',
});
assert.equal(checkupWb.worksheets.length, 6, 'Checkup Studio workbook must contain all 6 sheets');
const checkupSummaryWs = checkupWb.getWorksheet('Summary');
const feeWs = checkupWb.getWorksheet('Fund Fee Checkup');
const taxWs = checkupWb.getWorksheet('Tax-Free Switch Plan');
assert.ok(checkupSummaryWs && feeWs && taxWs, 'Checkup Summary, Fund Fee Checkup, and Tax-Free Switch Plan sheets must exist');
assert.equal(feeWs.getRow(4).getCell(2).value, 0.11, 'Fund Fee Checkup row 4 must hold editable Gross Return assumption');
assert.equal(feeWs.getRow(7).getCell(4).value, 'Regular (Higher Fee)', 'First scheme plan must appear in row 7 below assumptions strip');
const regularPlanFill = feeWs.getRow(7).getCell(4).fill as { fgColor?: { argb?: string } } | undefined;
assert.equal(regularPlanFill?.fgColor?.argb, 'FFFFF1F2', 'Regular plan cell must carry soft rose highlight');
const feeDragFormula = feeWs.getRow(7).getCell(11).value as { formula?: string } | undefined;
assert.ok(feeDragFormula?.formula?.includes('POWER('), '10Y Fee Drag must be a live POWER() formula linked to Gross Return');
assert.equal(feeWs.getRow(7).getCell(12).dataValidation?.type, 'list', 'Switch Status column must carry Excel dropdown validation');
assert.equal(taxWs.getRow(7).getCell(11).dataValidation?.type, 'list', 'Execution Status column must carry Excel dropdown validation');
const summaryLinkedVal = checkupSummaryWs.getRow(9).getCell(1).value as { formula?: string } | undefined;
assert.ok(summaryLinkedVal?.formula?.includes("'Fund Fee Checkup'!"), 'Summary KPI cards must link across sheets to Fund Fee Checkup');

const checkupBuf = await checkupWb.xlsx.writeBuffer();
const reloadedCheckupWb = new ExcelJSRef.Workbook();
await reloadedCheckupWb.xlsx.load(checkupBuf);
assert.equal(reloadedCheckupWb.worksheets.length, 6, 'Reloaded Checkup .xlsx buffer must retain all 6 sheets');
const reloadedFeeWs = reloadedCheckupWb.getWorksheet('Fund Fee Checkup');
assert.equal(reloadedFeeWs?.getRow(7).getCell(12).dataValidation?.type, 'list', 'Reloaded .xlsx must preserve Excel dropdown validations');

// 8. Sub-lakh Indian Rupee Exact Formatting Verification
const inrFormatter = new CurrencyFormatter('en-IN', 'INR', '₹');
assert.equal(inrFormatter.formatExactUnderLakh(49000), '₹49,000', 'Sub-lakh values must use exact Indian comma formatting');
assert.equal(inrFormatter.formatExactUnderLakh(16250), '₹16,250', 'Tax savings below ₹1 Lakh must avoid ₹16.3k rounding');
assert.equal(inrFormatter.formatExactUnderLakh(-49025), '-₹49,025', 'Negative sub-lakh values must retain exact comma notation');
assert.equal(inrFormatter.formatExactUnderLakh(7039000), '₹70.39 Lakh', 'Values >= ₹1 Lakh must format in Lakh notation');

// 9. Guided Broker Parsers: Zerodha Console Holdings + Equity Filtering + Zero Fabricated Dates
const coinHoldingsCsv = `\uFEFFInstrument,ISIN,Qty.,Avg. cost,LTP,Cur. val,P&L
RELIANCE,INE002A01018,25,2400.00,2900.00,"72,500.00","12,500.00"
"PARAG PARIKH FLEXI CAP, GROWTH",INF879O01027,2000.000,50.00,80.00,"1,60,000.00","60,000.00"
"HDFC MID-CAP OPPORTUNITIES - REGULAR PLAN",INF179K01BE1,1000.000,120.00,150.00,"1,50,000.00","30,000.00"
`;
const coinParsed = BrokerReportParser.parseBrokerCsvText(coinHoldingsCsv, {
    brokerSource: 'coin',
    asOfDateIso: '2026-12-01',
});
assert.equal(coinParsed.kind, 'holdings');
assert.equal(coinParsed.skippedNonMfCount, 1, 'Console equity stock INE row must be skipped cleanly');
assert.equal(coinParsed.schemes.length, 2, 'Two Mutual Fund rows must be parsed');
assert.equal(coinParsed.schemes[0].plan, 'direct', 'Unlabelled Coin MF row must default to direct plan');
assert.equal(coinParsed.schemes[1].plan, 'regular', 'Explicit Regular keyword must stay regular');
assert.equal(coinParsed.schemes[0].investedCost, 100000);
assert.equal(coinParsed.schemes[0].currentValue, 160000);
assert.equal(coinParsed.schemes[0].hasPurchaseDates, false, 'Holdings-only CSV must flag missing purchase dates');
assert.equal(coinParsed.schemes[0].xirrPct, null, 'Date-less Holdings must never fabricate XIRR');

const coinSummary = CasParserEngine.summarizePortfolio(coinParsed.schemes, '2026-12-01');
assert.equal(coinSummary.hasUndatedHoldings, true);
assert.equal(coinSummary.portfolioXirrPct, null, 'Portfolio summary must not fabricate XIRR when holdings lack dates');
const coinTaxPlan = TaxHarvestLotEngine.buildHarvestPlan(coinParsed.schemes, false, true);
assert.equal(coinTaxPlan.hasUndatedHoldings, true);
assert.equal(coinTaxPlan.recommendedHarvestedGainInr, 0, 'Date-less holdings must NOT fabricate >12m LTCG harvest eligibility');

// 10. Partial Zerodha Tradebook Reconciliation (Preserves Authoritative Holdings Quantity)
const coinTradebookCsv = `symbol,isin,trade_date,segment,trade_type,quantity,price
PARAG PARIKH FLEXI CAP,INF879O01027,2024-03-10,MF,buy,1200,60.00
RELIANCE,INE002A01018,2024-05-01,EQ,buy,10,2500.00
`;
const tbParsed = BrokerReportParser.parseBrokerCsvText(coinTradebookCsv, {
    brokerSource: 'coin',
    asOfDateIso: '2026-12-01',
});
assert.equal(tbParsed.kind, 'tradebook');
assert.equal(tbParsed.skippedNonMfCount, 1, 'EQ tradebook rows must be skipped');
const reconciled = BrokerReportParser.mergeTradebookIntoHoldings(coinParsed.schemes, tbParsed.schemes, '2026-12-01');
assert.equal(reconciled.matchedSchemesCount, 1);
assert.equal(reconciled.partialEarlierSchemesCount, 1);
const ppfasMerged = reconciled.schemes[0];
assert.equal(ppfasMerged.closingUnits, 2000, 'Partial Tradebook must never overwrite Holdings closingUnits');
assert.equal(ppfasMerged.currentValue, 160000, 'Partial Tradebook must preserve Holdings live valuation');
assert.equal(ppfasMerged.lots.length, 2, 'Should keep 1200 dated units + 800 unmatched earlier-balance units');
assert.equal(ppfasMerged.lots[0].units, 1200);
assert.equal(ppfasMerged.lots[0].isLongTerm, true);
assert.equal(ppfasMerged.lots[1].units, 800);
assert.equal(ppfasMerged.lots[1].isUndatedLot, true, 'Unmatched earlier balance must be marked undated');
assert.equal(ppfasMerged.lots[1].isLongTerm, false, 'Undated earlier balance must not be assumed >12m LTCG');
assert.equal(ppfasMerged.xirrPct, null, 'Partial Tradebook reconciliation must not invent XIRR from incomplete history');

// 11. Multi-Sheet .xlsx Priority (Equity Sheet First, Mutual Funds Sheet Second) & Legacy .xls Guard
assert.equal(BrokerReportParser.isLegacyBinaryXlsFile('console-report.xls'), true);
assert.equal(BrokerReportParser.isLegacyBinaryXlsFile('console-report.xlsx'), false);

const multiSheetWb = new ExcelJSRef.Workbook();
const eqSheet = multiSheetWb.addWorksheet('Equity');
eqSheet.addRows([
    ['Instrument', 'ISIN', 'Qty.', 'Avg. cost', 'LTP', 'Cur. val'],
    ['TCS', 'INE467B01029', 10, 3500, 4100, 41000],
]);
const mfSheet = multiSheetWb.addWorksheet('Mutual Funds');
mfSheet.addRows([
    ['Client Name', 'Investor'],
    ['Scheme Name', 'Folio No.', 'Units', 'Invested Value', 'Current Value'],
    ['Quant Active Fund Growth', '445566/01', 500, 125000, 195000],
]);
const multiBuf = await multiSheetWb.xlsx.writeBuffer();
const xlsxRes = await BrokerReportParser.readXlsxBuffer(multiBuf as ArrayBuffer, {
    brokerSource: 'groww',
    asOfDateIso: '2026-12-01',
});
assert.equal(xlsxRes.kind, 'holdings');
assert.equal(xlsxRes.sheetUsed, 'Mutual Funds', 'Multi-sheet .xlsx scan must read Mutual Funds sheet cleanly');
assert.equal(xlsxRes.schemes.length, 1);
assert.equal(xlsxRes.schemes[0].fundName, 'Quant Active Fund Growth');
assert.equal(xlsxRes.schemes[0].plan, 'direct', 'Unlabelled Groww sheet row defaults to direct');

// 12. Groww Capital Gains (Realised Redemptions) Safeguard
const growwCgCsv = `Name,Investor
PAN,ABCDE1234F
Scheme Name,ISIN,Buy Date,Sell Date,Units,Buy Value,Sell Value,STCG,LTCG
HDFC Flexi Cap Fund Direct Growth,INF179K01UT0,2022-01-10,2025-11-15,1000,100000,165000,0,65000
`;
const cgParsed = BrokerReportParser.parseBrokerCsvText(growwCgCsv, { brokerSource: 'groww' });
assert.equal(cgParsed.kind, 'capital_gains_only', 'Capital Gains realised report must not be imported as active holdings');
assert.equal(cgParsed.schemes.length, 0);
assert.equal(cgParsed.capitalGainsSummary?.ltcgInr, 65000);

// 13. CDSL / NSDL e-CAS PDF Text Extraction (INF Mutual Funds Only, Ignore INE Equities)
const cdslCasText = `
CONSOLIDATED ACCOUNT STATEMENT (CDSL e-CAS)
DP ID: IN302902 Client ID: 41234567
STATEMENT OF EQUITY HOLDINGS
INE002A01018 RELIANCE INDUSTRIES LTD 50.000 2950.00 147500.00
MUTUAL FUND FOLIOS HELD IN DEMAT FORM
INF879O01027 PARAG PARIKH FLEXI CAP FUND - DIRECT PLAN GROWTH 1,500.000 84.00 1,26,000.00
`;
const cdslSchemes = CasParserEngine.parseCasText(cdslCasText, '2026-12-01');
assert.equal(cdslSchemes.length, 1, 'CDSL parser must keep INF mutual funds and skip INE equity stocks');
assert.equal(cdslSchemes[0].isin, 'INF879O01027');
assert.equal(cdslSchemes[0].plan, 'direct');
assert.equal(cdslSchemes[0].currentValue, 126000);
assert.equal(cdslSchemes[0].hasPurchaseDates, false, 'Summary Demat snapshot without dates must preserve hasPurchaseDates: false');

// 14. GA4 Tool Completion Events Respect Prod Host & Admin Opt-Out Cookie Guards
const globalAny = globalThis as Record<string, unknown>;
const prevWindow = globalAny.window;
const prevDocument = globalAny.document;
try {
    const dispatched: Array<unknown[]> = [];
    const mockWin: Record<string, unknown> = {
        __IS_PROD_HOST__: false,
        location: { pathname: '/portfolio-checkup' },
        gtag: (...args: unknown[]) => dispatched.push(args),
    };
    const mockDoc: Record<string, unknown> = { cookie: '' };
    globalAny.window = mockWin;
    globalAny.document = mockDoc;

    AnalyticsService.trackGa4Event('xlsx_export', { export_source: 'portfolio_checkup' });
    assert.equal(dispatched.length, 0, 'Must skip GA4 event on non-prod host');

    mockWin.__IS_PROD_HOST__ = true;
    mockDoc.cookie = 'foo=bar; sipswp_admin_optout=1';
    AnalyticsService.trackGa4Event('pdf_export', { export_source: 'calculator' });
    assert.equal(dispatched.length, 0, 'Must skip GA4 event when admin opt-out cookie is present');

    mockDoc.cookie = 'foo=bar';
    AnalyticsService.trackGa4Event('cas_parsed', { source_format: 'cas_pdf', scheme_count: 4 });
    AnalyticsService.trackGa4Event('checkup_import_open', { broker_source: 'cas' });
    AnalyticsService.trackGa4Event('checkup_sample_switch', { sample_key: 'ltcg_harvester' });
    AnalyticsService.trackGa4Event('checkup_tab_switch', { tab_id: 'tax' });
    AnalyticsService.trackGa4Event('checkup_csv_load', { source_format: 'zerodha_holdings', scheme_count: 6 });
    assert.equal(dispatched.length, 5, 'Must fire GA4 events on prod host without opt-out cookie');
    assert.deepEqual(dispatched[0], [
        'event',
        'cas_parsed',
        { page_path: '/portfolio-checkup', source_format: 'cas_pdf', scheme_count: 4 },
    ]);
    assert.deepEqual(dispatched[1], [
        'event',
        'checkup_import_open',
        { page_path: '/portfolio-checkup', broker_source: 'cas' },
    ]);
    assert.deepEqual(dispatched[2], [
        'event',
        'checkup_sample_switch',
        { page_path: '/portfolio-checkup', sample_key: 'ltcg_harvester' },
    ]);
    assert.deepEqual(dispatched[3], [
        'event',
        'checkup_tab_switch',
        { page_path: '/portfolio-checkup', tab_id: 'tax' },
    ]);
    assert.deepEqual(dispatched[4], [
        'event',
        'checkup_csv_load',
        { page_path: '/portfolio-checkup', source_format: 'zerodha_holdings', scheme_count: 6 },
    ]);
} finally {
    globalAny.window = prevWindow;
    globalAny.document = prevDocument;
}

// 15. Default Pre-Retiree Sample: Realistic ~7.6% Liquid/Debt Annualised Growth & DEBT Exclusion from Sec 198 Harvesting (>12 Months)
const defaultSample = CasParserEngine.buildSamplePortfolio('pre_retiree_regular');
const defaultSummary = CasParserEngine.summarizePortfolio(defaultSample);
assert.equal(defaultSummary.totalCorpusInr, 7500000);
assert.equal(defaultSummary.totalProfitInr, 2280000, 'Default sample unrealised gain must stay ₹22.8 Lakh');
const liquidScheme = defaultSample.find((s) => s.folio === 'FOLIO-103');
assert.ok(liquidScheme, 'FOLIO-103 Liquid/Arbitrage sample scheme must exist');
assert.equal(liquidScheme.category, 'debt');
assert.ok(liquidScheme.xirrPct !== null && liquidScheme.xirrPct >= 6.5 && liquidScheme.xirrPct <= 8.5, `Expected realistic Liquid/Arbitrage annualised yield (~7.4-7.6%), got ${liquidScheme.xirrPct}`);
assert.ok(liquidScheme.lots[0].holdingDays > 365, 'FOLIO-103 sample must be held >12 months');
assert.equal(liquidScheme.lots[0].isLongTerm, false, 'Debt lot held >12 months must not become equity LTCG eligible');

const defaultTaxPlan = TaxHarvestLotEngine.buildHarvestPlan(defaultSample);
const debtHarvestRecs = defaultTaxPlan.recommendations.filter((r) => r.fundName.includes('Liquid / Arbitrage'));
assert.equal(debtHarvestRecs.length, 0, 'DEBT folio (>12 months) must remain excluded from Section 198 equity LTCG harvesting');

console.log('ALL PORTFOLIO CHECKUP TS ENGINE TESTS PASSED');
