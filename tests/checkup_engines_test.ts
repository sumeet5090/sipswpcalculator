import assert from 'node:assert/strict';
import { XirrEngine } from '../assets/js/calculators/engines/XirrEngine.ts';
import { CasParserEngine } from '../assets/js/calculators/engines/CasParserEngine.ts';
import { TaxHarvestLotEngine } from '../assets/js/calculators/engines/TaxHarvestLotEngine.ts';
import { ThreeBucketEngine } from '../assets/js/calculators/engines/ThreeBucketEngine.ts';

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

// 4. ThreeBucketEngine Crash Safety Check (-35% Year-1 Market Drop)
const safeCrashPlan = ThreeBucketEngine.simulate({
    corpusInr: 7500000,
    monthlyWithdrawalInr: 25000,
    years: 20,
    inflationPct: 6,
    crashScenario: 'year1_crash',
});
assert.equal(safeCrashPlan.equitySoldDuringCrashInr, 0, '3-Year Cash Cushion must prevent selling equity at loss in Year 1 crash');
assert.equal(safeCrashPlan.survivedYears, 20, 'Classic 4.0% SWR plan must survive all 20 years even after -35% Year-1 crash');

const aggressiveCrashPlan = ThreeBucketEngine.simulate({
    corpusInr: 7500000,
    monthlyWithdrawalInr: 45000,
    years: 20,
    inflationPct: 6,
    crashScenario: 'year1_crash',
});
assert.equal(aggressiveCrashPlan.equitySoldDuringCrashInr, 0, 'Cash cushion still shields Year-1 crash on higher withdrawals');
assert.ok(aggressiveCrashPlan.survivedYears < 20, 'High 7.2% inflation-adjusted withdrawal after -35% crash accurately flags early depletion');

console.log('ALL PORTFOLIO CHECKUP TS ENGINE TESTS PASSED');
