---
og_image: "/assets/og/og-retirement-calculator.jpg"
title: "Retirement Calculator India — SIP & SWP Pension Planner"
subtitle: "Free retirement calculator for India. Model your SIP accumulation phase and SWP pension drawdown in one tool. See exactly how long your corpus lasts using the 4% safe withdrawal rule."
meta_desc: "Plan your retirement with dual-phase modeling: build wealth via Step-Up SIP and generate pension via SWP. Accurate 4% rule and inflation modeling in PDF."
keywords: "retirement calculator india, retirement planning calculator, swp retirement calculator, retirement corpus calculator, pension planning calculator, mutual fund retirement calculator"
schema_name: "Retirement Calculator India — SIP to SWP Pension Planner"
seo_category: "retirement"
type: "calculator"
date: "2026-08-01"
updated_at: "2026-11-12"
---

---

> **Direct Answer (BLUF):** Retirement planning in India covers two stages: **Wealth Accumulation (Step-Up SIP)** to build a corpus and **Tax-Efficient Payouts (SWP)** to generate monthly retirement income. Using the Indian **3-Bucket Strategy** with a 3.5%–4.5% safe withdrawal rate guards your savings against 6% CPI inflation and early market falls.

With defined-benefit corporate pensions largely gone, urban hospital costs rising at 10%–14% a year, and longer life expectancies (85 to 90 years), Indian retirees need a clear link between their working-age SIPs and post-retirement monthly SWP payouts.

This **Retirement Calculator** models monthly Systematic Investment Plans (SIP), yearly salary step-ups, inflation-linked retirement expenses, and Systematic Withdrawal Plans (SWP) under **Section 198 of the Income-tax Act, 2025** (formerly Section 112A), so you can check whether your corpus lasts.

---

## The Dual-Phase Lifecycle Architecture: Continuity from SIP to SWP

Traditional retirement tools treat accumulation and retirement as two isolated silos. In reality, your retirement is a single continuous capital lifecycle:

```
Working Years (Age 25 to 60)               Retirement Years (Age 60 to 90+)
◄─────────────────────────────────────────► ◄──────────────────────────────────────────►
Phase 1: Wealth Accumulation (SIP)          Phase 2: Wealth Decumulation (SWP)
• Disciplined monthly contributions         • Systematic monthly pension withdrawals
• Compounding in high-alpha equities        • Inflation-adjusted annual hike (5%–7%)
• Step-up top-ups matching career growth    • 3-Bucket asset allocation de-risking
• Minimal redemptions; tax deferred         • Section 198 LTCG tax-harvesting
                                      ▲
                                      │
                           Corpus Crossover Point
                           (Retirement Date: Age 60)
                           Corpus Target: ₹2 Cr to ₹10 Cr
```

### Phase 1: Wealth Accumulation (SIP Phase)
During your working years, monthly equity SIPs compound faster when you add an **Annual Step-Up** (raising contributions by 5% to 10% each year with appraisals):

<div class="font-financial-mono text-sm sm:text-base font-bold bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 text-slate-900 my-4 overflow-x-auto">
  FV<sub>accum</sub> = ∑<sub>y=1..Y</sub> [ P<sub>y</sub> × ∑<sub>m=1..12</sub> (1 + r<sub>acc</sub>)<sup>12(Y − y) + (13 − m)</sup> ]
</div>

Where P<sub>y</sub> is the stepped-up monthly investment in year <em>y</em>, r<sub>acc</sub> is the monthly accumulation return (typically 12% p.a. for equity portfolios), and <em>Y</em> is total accumulation years.

### Phase 2: Wealth Decumulation (SWP Drawdown Phase)
Upon retirement, your salary ceases, but household living costs continue to rise. Instead of locking your entire corpus into low-yielding, heavily taxed traditional bank fixed deposits or annuities, your wealth remains invested in a balanced, conservative growth portfolio (hybrid and debt funds yielding 7% to 9% p.a.). 

You set up a **Systematic Withdrawal Plan (SWP)** that automatically deposits a fixed amount into your bank account on the 1st of every month, while the remaining balance continues to compound:

<div class="font-financial-mono text-sm sm:text-base font-bold bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 text-slate-900 my-4 overflow-x-auto">
  B<sub>t</sub> = B<sub>t−1</sub> × (1 + r<sub>ret</sub>) − W<sub>t</sub>
</div>

Where B<sub>t</sub> is the closing corpus at month <em>t</em>, r<sub>ret</sub> is the monthly portfolio return during retirement, and W<sub>t</sub> is the monthly withdrawal amount, adjusted annually for inflation (W<sub>y</sub> = W<sub>1</sub> × (1 + i)<sup>y−1</sup>).

---

## Mathematical Derivation: Calculating Your Required Retirement Corpus

How much money do you actually need to retire in India? To avoid outliving your savings, your retirement corpus must support your monthly living expenses across a 30-year post-retirement horizon while compounding against persistent inflation.

### The Real Rate of Return (r<sub>real</sub>)
Because your corpus generates investment returns while inflation simultaneously increases your living expenses, calculations must utilise the **Fisher Real Rate of Return**:

<div class="font-financial-mono text-sm sm:text-base font-bold bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 text-slate-900 my-4 overflow-x-auto">
  r<sub>real</sub> = (1 + r) / (1 + i) − 1
</div>

Where:
* **r**: Nominal annual portfolio return in retirement (typically 8.0% p.a. in a 50:50 debt/equity hybrid allocation).
* **i**: Expected annual inflation rate (typically 6.0% p.a. for Indian retirees).
* **r<sub>real</sub>**: (1 + 0.08) / (1 + 0.06) − 1 = 1.08 / 1.06 − 1 ≈ 1.8868% per year.

### Required Corpus Formula (Present Value of Growing Annuity Due)
The total retirement corpus (C<sub>ret</sub>) required at the date of retirement to sustain an annual expense (E<sub>1</sub>) increasing by inflation rate <em>i</em> for <em>N</em> years is:

<div class="font-financial-mono text-sm sm:text-base font-bold bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 text-slate-900 my-4 overflow-x-auto">
  C<sub>ret</sub> = E<sub>1</sub> × [ (1 − ((1 + i) / (1 + r))<sup>N</sup>) / (r − i) ] × (1 + r<sub>ret_monthly</sub>)
</div>

When r > i, this ensures that your corpus balance gracefully covers three decades of withdrawals with an adequate terminal buffer.

---

## Why the Global "4% Rule" Fails in India (And the True Indian Safe Withdrawal Rate)

The classic **4% Rule** assumes 2.5% inflation over a 30-year retirement, allowing you to withdraw 4% of your starting corpus in Year 1 and raise it by inflation each year.

Applying that 4% rate blindly in India can deplete your corpus early because Indian household and medical costs rise much faster.

### Why Indian Retirement Needs a 3.0% to 3.5% Safe Withdrawal Rate

* **Higher CPI & Medical Inflation:** Indian household inflation runs at 5.5%–7.0% and private healthcare costs rise 11%–14% a year.
* **No Universal Pension Safety Net:** Private-sector retirees fund 30 to 40 years of post-retirement expenses out of personal savings (EPF, PPF, NPS, and mutual funds).
* **More Conservative Starting Rate:** On a **₹2 Crore** corpus, a 4% rule withdraws ₹8 Lakh/year (**₹66,666/month**), which carries meaningful depletion risk if returns dip early. Under an **Indian benchmark of 3.25%**, you start at ₹6.50 Lakh/year (**₹54,166/month**), giving your corpus a stronger cushion past age 90.

---

## Master Retirement Corpus & Longevity Matrix

To help you size your financial goals, the table below illustrates how long your accumulated corpus will last under varying initial monthly expense levels, assuming:
1. **Pre-Retirement Monthly Expenses:** Displayed at retirement age (Year 1).
2. **Annual SWP Step-Up (Inflation Hike):** 6.0% each year.
3. **Post-Retirement Portfolio Return:** 8.5% CAGR (balanced hybrid asset allocation).

### Corpus Longevity Matrix (Years Until Exhaustion)

| Starting Retirement Corpus | ₹50,000 / mo Initial SWP | ₹75,000 / mo Initial SWP | ₹1,00,000 / mo Initial SWP | ₹1,50,000 / mo Initial SWP | ₹2,00,000 / mo Initial SWP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **₹1.0 Crore** | **22.7 Years** | 13.5 Years | 9.7 Years | 6.2 Years | 4.5 Years |
| **₹1.5 Crores** | **Perpetual (40+ Yrs)** | **22.7 Years** | 15.6 Years | 9.7 Years | 7.0 Years |
| **₹2.0 Crores** | **Perpetual (40+ Yrs)** | **34.8 Years** | **22.7 Years** | 13.5 Years | 9.7 Years |
| **₹3.0 Crores** | **Perpetual (40+ Yrs)** | **Perpetual (40+ Yrs)** | **Perpetual (40+ Yrs)** | **22.7 Years** | 15.6 Years |
| **₹5.0 Crores** | **Perpetual (40+ Yrs)** | **Perpetual (40+ Yrs)** | **Perpetual (40+ Yrs)** | **Perpetual (40+ Yrs)** | **31.4 Years** |

### Interpreting "Perpetual" Corpus Status
When an entry is marked **Perpetual (40+ Years)**, your initial annual withdrawal rate is below **3.25%**. The annual investment returns generated by your portfolio exceed your annual withdrawals, allowing your nominal corpus balance to actually **increase over time**, preserving legacy wealth for your heirs while funding your entire retirement.

---

## Sequence-of-Returns Risk (SRR) & The 3-Bucket Asset Allocation Strategy

The single greatest threat to a retiree is not an average market return, but **Sequence-of-Returns Risk (SRR)**. If you retire into a prolonged bear market (such as 2000–2003 or 2008), withdrawing money from equity mutual funds when NAVs are down 30% permanently crystallizes paper losses. You are forced to sell more units to generate the same monthly rupee pension, permanently impairing your portfolio's ability to recover.

To completely insulate your retirement from sequence risk, top Indian wealth advisors implement the institutional **3-Bucket Retirement Architecture**:

```
TOTAL RETIREMENT CORPUS (e.g., ₹3 Crores)
  │
  ├──► BUCKET 1: Cash & Immediate Liquidity (Years 1 to 3: ~10%–12% of Corpus)
  │    • Instruments: Overnight Funds, Liquid Funds, High-Yield Savings
  │    • Purpose: 100% Capital Protection. Direct monthly SWP payouts.
  │    • Duration: 36 months of predictable cash flow. Zero market risk.
  │
  ├──► BUCKET 2: Income & Medium-Term Stability (Years 4 to 8: ~30%–35% of Corpus)
  │    • Instruments: Short-Duration Debt, Banking & PSU Debt, Corporate Bonds, FDs
  │    • Purpose: Stable yield (6.5%–7.5% p.a.). Refills Bucket 1 during annual reviews.
  │    • Duration: 5 years of stability. Absorbs short-term market turbulence.
  │
  └──► BUCKET 3: Long-Term Growth & Inflation Defense (Years 9+: ~50%–55% of Corpus)
       • Instruments: Nifty 50 Index, Flexi-Cap Funds, Multi-Asset Allocation Funds
       • Purpose: High-compounding engine (11%–13% CAGR) to defeat CPI inflation.
       • Mechanism: Systematically harvested into Bucket 2 only during bull markets.
```

### How the 3-Bucket System Protects You
If a severe 2-year market crash occurs right after you retire:
* Your monthly pension continues smoothly from **Bucket 1**, which sits safely in cash and liquid funds.
* **Bucket 3 (Equities)** is left completely untouched, giving stock prices 3 to 5 full years to recover without ever being sold at distressed valuations.
* When equities rebound to new all-time highs, you rebalance by skimming profits from Bucket 3 to replenish Buckets 1 and 2.

---

## Taxation in Retirement: Mutual Fund SWP vs. Bank FD vs. Annuity

Indian retirees have traditionally placed their entire life savings into bank fixed deposits or insurance pension annuities. However, when evaluated on **post-tax cash-flow efficiency**, Systematic Withdrawal Plans (SWP) in mutual funds vastly outperform traditional fixed-income products under the latest tax legislation (Finance No. 2 Act, 2024).

### Comparative Tax Efficiency Analysis (Assuming 30% Slab Rate)

| Metric | Bank Fixed Deposit (FD) | Insurance Pension Annuity | Mutual Fund SWP (Equity-Oriented) |
| :--- | :--- | :--- | :--- |
| **Gross Yield** | 6.8% to 7.2% p.a. | 5.5% to 6.2% p.a. | 9.0% to 11.0% p.a. (Market-linked) |
| **Tax Treatment** | Taxed at **Marginal Slab Rate (up to 30% + cess)** | Taxed as salary income at **Slab Rate (up to 30%)** | Capital Gains Tax (**Only gain portion is taxable**) |
| **Tax Deducted at Source (TDS)** | Yes (10% TDS under Section 194A) | Yes | **Zero TDS** for resident Indian investors |
| **Exemption Available** | ₹50,000 under Section 80TTB (Seniors) | None | **₹1,25,000 / year tax-free** under Section 198 (formerly 112A) |
| **LTCG Tax Rate** | Full interest taxed at slab | Full pension taxed at slab | **12.5%** on gains exceeding ₹1.25 Lakh |
| **Net Post-Tax Yield** | **4.7% to 5.0% p.a.** | **3.8% to 4.3% p.a.** | **8.2% to 9.8% p.a.** |
| **Inflation Protection** | None (Negative real return) | None (Locked flat pension) | **Excellent** (Underlying equity beats CPI) |

### The "Capital vs. Gain" SWP Tax Advantage
When you withdraw ₹1,00,000 from a bank FD, you pay up to 30% tax on the entire interest generated. 

In contrast, when you initiate a **₹1,00,000 monthly SWP** from a mutual fund, each redemption consists of two parts:
1. **Return of Principal Capital (e.g., ₹70,000):** 100% Tax-Free.
2. **Realised Capital Gain (e.g., ₹30,000):** Subject to Section 198 (formerly Section 112A).

Because only ₹30,000 of your ₹1,00,000 withdrawal is taxable gain, and you enjoy a **₹1,25,000 annual tax-free LTCG exemption**, an Indian retiree can withdraw between **₹6 Lakhs to ₹10 Lakhs annually via SWP with virtually zero income tax liability!**

---

## 3 Real-World Indian Retirement Case Studies

### Case Study 1: Arvind & Sunita (Age 60 & 58), Traditional Comfort in Pune
* **Pre-Retirement Corpus Accumulated:** ₹2.75 Crores (Provident fund, gratuity, and 20 years of equity SIPs).
* **Monthly Expense Requirement:** ₹85,000 / month.
* **Asset Allocation:** 
  * Bucket 1 (₹30 Lakhs in Liquid & Arbitrage Funds) covers 3 years of living costs.
  * Bucket 2 (₹95 Lakhs in Banking & PSU Debt Funds) generating ~7% p.a.
  * Bucket 3 (₹1.50 Crores in Flexi-Cap & Nifty 50 Index Funds) targeting 12% p.a.
* **Outcome:** At an initial withdrawal rate of just **3.7%**, their portfolio easily supports a 6% annual inflation step-up. Even after 30 years (Age 90), their projected terminal portfolio value exceeds **₹4.8 Crores**, leaving a substantial legacy for their grandchildren.

### Case Study 2: Deepak (Age 45), The Early FIRE Retiree in Bengaluru
* **Financial Goal:** Retire early from IT management at age 45 with a 40-year horizon (Age 45 to 85).
* **Corpus Accumulated:** ₹4.20 Crores.
* **Monthly Expense Requirement:** ₹1,10,000 / month (Initial annual withdrawal: ₹13.20 Lakhs).
* **Strategy:** Because his time horizon is a massive 40 years, an ultra-safe withdrawal rate of **3.14%** is mandatory. Deepak maintains an aggressive 60% equity / 40% debt allocation, allowing equity growth to overcome 40 years of cumulative inflation.
* **Outcome:** The calculator confirms zero exhaustion risk. The portfolio survives multiple market cycles, generating continuous monthly cash flows without depleting the starting real purchasing power.

### Case Study 3: Rajesh (Age 48), Late Starter Catch-Up Strategy
* **Current Corpus:** ₹40 Lakhs at age 48; planning to retire at age 58 (10-Year Horizon).
* **Desired Retirement Pension:** ₹70,000 / month at age 58.
* **Strategy:** The retirement calculator identifies that a target corpus of **₹2.10 Crores** is required at age 58. Starting with his existing ₹40 Lakhs compounding at 11%, Rajesh has a gap of ₹1.05 Crores.
* **Solution:** He activates a **12% Step-Up SIP** starting at **₹45,000/month**. By synchronizing his career peak with aggressive savings, Rajesh closes the retirement gap completely before his 58th birthday.

---

## Frequently Asked Questions (FAQ)

### What is a Retirement Calculator?
A Retirement Calculator is a comprehensive financial planning tool that projects both phases of retirement: the wealth accumulation phase (monthly SIP investments and annual top-ups during your working career) and the wealth drawdown phase (Systematic Withdrawal Plans, or SWP, providing an inflation-adjusted monthly pension after retirement).

### How much retirement corpus do I need in India?
As a standard rule of thumb, an urban Indian investor requires a retirement corpus equal to **25 to 30 times their annual living expenses at the date of retirement**. For example, if your household living expenses are expected to be ₹1,00,000 per month (₹12 Lakhs/year) when you retire, you will require a corpus between **₹3.0 Crores and ₹3.6 Crores** to sustain a safe 30-year retirement against 6% annual inflation.

### What is the 4% rule, and does it work in India?
The 4% rule states that if you withdraw 4% of your total retirement corpus in your first year of retirement and adjust that amount for inflation each year, your money should last for at least 30 years. While effective in low-inflation economies like the US, in India, where inflation averages 6%–7%, a more conservative **Safe Withdrawal Rate (SWR) of 3.0% to 3.5%** is recommended to prevent premature capital exhaustion.

### What is an SWP, and why is it better than Fixed Deposit interest?
A Systematic Withdrawal Plan (SWP) allows you to withdraw a fixed sum from your mutual fund investments every month while the remaining balance continues to compound. SWP is vastly superior to bank fixed deposit interest because:
1. Only the capital gains component of each withdrawal is taxed, whereas 100% of FD interest is taxed at your highest income slab rate (up to 30% + cess).
2. Equity mutual fund SWPs benefit from the **₹1,25,000 annual tax-free LTCG exemption** under Section 198 of the Income-tax Act, 2025 (formerly Section 112A).
3. The remaining mutual fund corpus can compound at 8%–11%, outperforming fixed deposits after inflation.

### What annual inflation rate should I assume for retirement planning in India?
You should assume a general consumer price inflation (CPI) rate of **6.0% p.a.** for everyday household expenses. However, for healthcare and medical emergency buffers, you should model an inflation rate of **10.0% to 12.0% p.a.**, as medical treatments in private Indian hospitals inflate at nearly double the headline CPI rate.

### How does the 3-bucket retirement strategy work?
The 3-bucket strategy divides your retirement savings into three functional asset pools:
* **Bucket 1 (Cash/Liquid, Years 1–3):** 36 months of living expenses in liquid funds and high-yield savings to provide risk-free monthly pensions.
* **Bucket 2 (Income/Debt, Years 4–8):** High-quality short-duration debt funds generating 6.5%–7.5% p.a. to refill Bucket 1.
* **Bucket 3 (Growth/Equity, Years 9+):** Diversified equity mutual funds generating 11%–13% p.a. to ensure your wealth outpaces long-term inflation.

### How are mutual fund SWP withdrawals taxed under FY 2026–27 Rules?
Under Section 198 of the Income-tax Act, 2025 (formerly Section 112A), long-term capital gains on equity mutual funds held for more than 12 months are **tax-free up to ₹1,25,000 per financial year**. Gains above this limit are taxed at **12.5%** plus 4% cess. Because each SWP payout includes a large return of principal, your effective tax outgo in retirement usually stays under 3% to 5%.

### Can I retire early (FIRE) in India at age 40 or 45?
Yes, but retiring early means funding a **40 to 45 year post-retirement horizon**. Target a corpus of **35 to 40 times annual expenses**, keep your starting withdrawal rate below **3.0%**, follow a 3-bucket allocation with at least 50% equity, and carry dedicated family health cover with a ₹50 Lakh to ₹1 Crore super top-up policy.

---

## Related Calculators & Planning Tools
* [SWP Calculator](/swp-calculator), Simulate month-by-month systematic withdrawals, longevity, and capital gains tax impact.
* [SIP Calculator](/sip-calculator), Calculate returns and wealth accumulation for regular monthly investments.
* [Step-Up SIP Calculator](/sip-step-up-calculator), Accelerate your retirement corpus buildup by stepping up annual contributions.
* [1 Crore SIP Calculator](/my-first-crore-calculator), Calculate required monthly SIPs to hit your first milestone on the way to retirement.
* [Target Corpus Calculator](/target-corpus-calculator), Reverse-engineer your target retirement corpus based on future living expenses.
* [Inflation Calculator](/inflation-calculator), Project how 5% to 10% inflation impacts your future living costs.
