---
title: "SIP Calculator India: Step-Up Returns & Free Formula Excel"
subtitle: "Free SIP calculator with step-up (top-up) compounding for Indian mutual funds. Project returns, view interactive charts, and export Free Formula Excel (.xlsx) & PDF."
meta_desc: "See ₹10,000/mo grow to ₹99.91 Lakh in 20 yrs (₹1.99 Crore with 10% step-up). Model inflation, post-tax returns & export Free Formula Excel (.xlsx) & PDF."
keywords: "sip calculator, free sip calculator, sip return calculator, step up sip calculator, mutual fund sip calculator india, sip calculation formula, sip tax rules"
schema_name: "SIP Calculator India — Mutual Fund SIP Return Planner"
seo_category: "growth"
type: "calculator"
date: "2026-02-25"
updated_at: "2026-11-27"
og_image: "/assets/og/og-sip-calculator.jpg"
---

---

## The Complete Guide to Systematic Investment Plans (SIP) in India (2026 Edition)

> **Direct Answer (BLUF):** A **Systematic Investment Plan (SIP)** is an automated wealth-building mechanism where an investor deploys a fixed sum monthly into mutual funds. By leveraging **Rupee Cost Averaging** and **monthly geometric compounding**, a ₹10,000 monthly SIP at a historical 12% equity CAGR grows into **₹23.23 Lakhs in 10 years**, **₹50.46 Lakhs in 15 years**, and **₹99.91 Lakhs (nearly ₹1 Crore) in 20 years**. With a 10% annual step-up, that same 20-year corpus doubles to **₹1.99 Crores**. Under **Section 198 of the Income-tax Act, 2025** (formerly Section 112A), equity LTCG is exempt up to ₹1,25,000/year and taxed at **12.5% base rate (13.0% effective with 4% cess)** thereafter.

A **Systematic Investment Plan (SIP)** is a disciplined investment methodology that allows individuals to invest a predetermined sum of money into a mutual fund scheme at specified regular intervals, typically monthly, weekly, or quarterly. Rather than attempting to predict short-term equity market fluctuations or deploying irregular lump-sum amounts, a SIP automates wealth accumulation by purchasing fund units across every phase of the market cycle.

In 2026, against a backdrop of global macroeconomic shifts, dynamic interest rate environments, and evolving Indian capital gains tax legislation, SIPs represent the bedrock of personal financial planning for retail and high-net-worth investors across India. Over ₹28,000 Crore flows into Indian mutual funds every month via SIP accounts, underscoring its status as the premier vehicle for building long-term financial independence, retirement corpuses, higher education funds, and generational wealth.

---

## 1. The Mathematical Mechanics of SIP Compounding

To extract maximum utility from a SIP calculator, investors must understand the exact mathematical principles governing future value projections. A monthly mutual fund SIP is structured mathematically as an **Annuity Due**—a recurring series of equal cash flows deposited at the commencement of each compounding period.

### The Future Value of Annuity Due Formula

The terminal maturity value of a periodic SIP is computed using the following compounding equation:

<div class="font-financial-mono text-sm sm:text-base font-bold bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 text-slate-900 my-4 overflow-x-auto">
  FV = P × [ ((1 + i)<sup>n</sup> − 1) / i ] × (1 + i)
</div>

Where:
* **FV** = Future Value (the terminal maturity corpus at the end of the investment tenure).
* **P** = Fixed investment instalment deposited at each interval (e.g., ₹10,000 per month).
* **i** = Periodic rate of return, calculated as:
  <code>i = Annual Expected Return Rate (in decimal) / 12</code>
  *(For instance, an expected annual CAGR of 12% equates to i = 0.12 / 12 = 0.01 per month).*
* **n** = Total number of instalments deployed over the tenure:
  <code>n = Tenure in Years × 12</code>

### The Annuity Due Multiplier: Why × (1 + i) Matters

Standard financial literature often presents the basic annuity formula without the trailing (1 + i) factor. However, because SIP instalments in Indian mutual funds are deducted and allocated into units on the SIP transaction date (at the beginning of each monthly cycle), each instalment compounds for that immediate month before the subsequent instalment is debited. 

The factor (1 + i) credits this initial monthly compounding window, ensuring complete computational parity with the official calculation standards published by the **Association of Mutual Funds in India (AMFI)**.

```
Monthly Instalment (P)
        │
        ▼
   [ Month 1 ] ──► Compounded for n months      ──► P × (1 + i)^n
   [ Month 2 ] ──► Compounded for (n - 1) months ──► P × (1 + i)^(n - 1)
   [ Month 3 ] ──► Compounded for (n - 2) months ──► P × (1 + i)^(n - 2)
        │
   [ Month n ] ──► Compounded for 1 month       ──► P × (1 + i)^1
        │
        ▼
   Sum of Geometric Series = P × [((1 + i)^n - 1) / i] × (1 + i)
```

---

## 2. Rupee Cost Averaging: The Mathematical Antidote to Volatility

The most profound structural advantage of a SIP over a lump-sum allocation is **Rupee Cost Averaging (RCA)**. Equity markets do not move in linear upward trajectories; they experience cyclical expansions, steep corrections, and extended phases of sideways consolidation.

When an investor commits a static rupee amount each month, the number of mutual fund units purchased fluctuates inversely with the Net Asset Value (NAV) of the scheme:
* When the market crashes and NAV falls, the fixed SIP instalment buys **more units**.
* When the market rallies and NAV rises, the fixed SIP instalment buys **fewer units**.

### Empirical Demonstration: Volatile Market vs. Static Investment

Consider an investor deploying ₹10,000 per month across a 6-month market correction and subsequent recovery:

| Month | Market Sentiment | Scheme NAV (₹) | Units Purchased (₹10,000 ÷ NAV) | Total Cumulative Units | Cumulative Invested (₹) |
|:---:|:---|:---:|:---:|:---:|:---:|
| **Month 1** | Bull Market Peak | ₹100.00 | 100.00 | 100.00 | ₹10,000 |
| **Month 2** | Initial Correction | ₹85.00 | 117.65 | 217.65 | ₹20,000 |
| **Month 3** | Bear Market Bottom | ₹70.00 | 142.86 | 360.51 | ₹30,000 |
| **Month 4** | Partial Rebound | ₹80.00 | 125.00 | 485.51 | ₹40,000 |
| **Month 5** | Steady Consolidation | ₹90.00 | 111.11 | 596.62 | ₹50,000 |
| **Month 6** | Return to Peak | ₹100.00 | 100.00 | **696.62** | ₹60,000 |

### The Mathematical Outcome
* **Simple Average Market NAV:** (100 + 85 + 70 + 80 + 90 + 100) ÷ 6 = **₹87.50**
* **Average Cost Per Unit Paid by SIP Investor:** ₹60,000 Total Invested ÷ 696.62 Units = **₹86.13**
* **Portfolio Value at Month 6:** 696.62 units × ₹100.00 = **₹69,662**
* **Net Absolute Gain:** +₹9,662 (**+16.10%** return), even though the index simply ended exactly where it started!

This mathematical reality proves that market drawdowns are not risks for a SIP investor; they are **unit-accumulation engines** that speed up long-term terminal wealth.

---

## 3. How Compounding Works: Multi-Decade Wealth Milestones

Compounding is non-linear. In the initial 5 to 7 years of a SIP, the growth of your portfolio feels modest because your own principal contributions constitute the overwhelming majority of the total portfolio value. However, between years 10 and 20, the compounding engine enters its exponential phase, where annual returns generated by the accumulated corpus far exceed your annual contributions.

The following milestone matrix demonstrates the terminal maturity value of various monthly SIP amounts assuming a conservative **12% CAGR** (the historical benchmark for diversified Indian equity funds over rolling 15-year periods):

| Monthly SIP | 5 Years (₹) | 10 Years (₹) | 15 Years (₹) | 20 Years (₹) | 25 Years (₹) | 30 Years (₹) |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|
| **₹2,500** | ₹2.06 Lakh | ₹5.81 Lakh | ₹12.61 Lakh | ₹24.98 Lakh | ₹47.44 Lakh | ₹88.24 Lakh |
| **₹5,000** | ₹4.12 Lakh | ₹11.62 Lakh | ₹25.23 Lakh | ₹49.96 Lakh | ₹94.88 Lakh | **₹1.76 Crore** |
| **₹10,000** | ₹8.25 Lakh | ₹23.23 Lakh | ₹50.46 Lakh | **₹99.91 Lakh** | **₹1.90 Crore** | **₹3.53 Crore** |
| **₹15,000** | ₹12.37 Lakh | ₹34.85 Lakh | ₹75.69 Lakh | **₹1.50 Crore** | **₹2.85 Crore** | **₹5.29 Crore** |
| **₹25,000** | ₹20.62 Lakh | ₹58.08 Lakh | **₹1.26 Crore** | **₹2.50 Crore** | **₹4.74 Crore** | **₹8.82 Crore** |
| **₹50,000** | ₹41.24 Lakh | **₹1.16 Crore** | **₹2.52 Crore** | **₹5.00 Crore** | **₹9.49 Crore** | **₹17.65 Crore** |
| **₹1,00,000** | ₹82.49 Lakh | **₹2.32 Crore** | **₹5.05 Crore** | **₹9.99 Crore** | **₹18.98 Crore** | **₹35.30 Crore** |

### The Exponential Shift: Principal vs. Gains
For a ₹10,000 monthly SIP running for 30 years:
* Total Out-of-Pocket Capital Invested: **₹36.00 Lakh**
* Total Compounded Capital Gains Earned: **₹3.17 Crore**
* Final Maturity Value: **₹3.53 Crore**
* **Capital Gains represent 89.8% of the entire final corpus!**

---

## 4. SEBI Mutual Fund Categories & Realistic Return Benchmarks (2026)

When configuring your expected rate of return in our SIP calculator, choosing an evidence-based CAGR is essential. Projecting unrealistic returns (such as 20% or 25% annualised over multiple decades) leads to dangerous planning deficits.

Under SEBI guidelines, mutual funds in India are segmented into distinct asset classes with historical rolling return profiles:

| Fund Category | Primary Asset Universe | Ideal Time Horizon | Realistic Long-Term Expected CAGR | Volatility Risk Level |
|:---|:---|:---:|:---:|:---:|
| **Large Cap Funds / Nifty 50 Index** | Top 100 established Indian enterprises | 5+ Years | **11.0% – 12.5%** | Moderate |
| **Flexi Cap / Multi Cap Funds** | Dynamic blend of large, mid, and small-cap stocks | 7+ Years | **12.5% – 14.0%** | Moderate-High |
| **Mid Cap Funds** | Companies ranked 101st to 250th by market cap | 8+ Years | **13.5% – 15.5%** | High |
| **Small Cap Funds** | Companies ranked 251st onwards | 10+ Years | **14.5% – 17.0%** | Very High |
| **Aggressive Hybrid Funds** | 65%–80% Equity + 20%–35% Fixed Income | 4+ Years | **10.5% – 12.0%** | Moderate |
| **Balanced Advantage / Dynamic Asset** | Dynamically shifts equity allocation based on P/E | 3+ Years | **9.5% – 11.0%** | Low-Moderate |
| **Conservative Hybrid / Debt Funds** | Fixed income securities with marginal equity exposure | 3+ Years | **7.0% – 8.5%** | Low |

> **Prudent Planning Standard:** For general goal-planning over a 10-to-20-year horizon, assuming a **12% CAGR** provides a realistic, historically grounded baseline for diversified Indian equity mutual funds.

---

## 5. Flat SIP vs. Step-Up SIP: Beating Lifestyle & Cost Inflation

A major flaw in traditional financial planning is assuming a constant, flat SIP amount throughout an entire career. When you enter the workforce at age 25 earning ₹40,000 per month, a ₹5,000 monthly SIP represents 12.5% of your income. By age 35, if your monthly income has increased to ₹1,50,000, continuing to invest that same ₹5,000 represents just 3.3% of your earnings.

Also, retail inflation in India typically averages **5.5% to 6.5% annually**. A flat ₹10,000 monthly SIP loses roughly half of its real purchasing power every 11 to 12 years.

### The Step-Up (Top-Up) Solution
A **Step-Up SIP** automatically increments your monthly instalment by a fixed percentage (e.g., 10%) or a fixed rupee sum (e.g., ₹1,000) every 12 months. This matches your investment growth with your career increments.

### Comparison Table: ₹10,000 Starting Monthly SIP @ 12% CAGR over 20 Years

| Parameter | Traditional Flat SIP | 5% Annual Step-Up SIP | 10% Annual Step-Up SIP | 15% Annual Step-Up SIP |
|:---|:---:|:---:|:---:|:---:|
| **Starting Monthly SIP (Year 1)** | ₹10,000 | ₹10,000 | ₹10,000 | ₹10,000 |
| **Final Monthly SIP (Year 20)** | ₹10,000 | ₹25,270 | ₹61,159 | ₹1,42,318 |
| **Total Principal Invested** | ₹24.00 Lakh | ₹39.68 Lakh | ₹68.73 Lakh | ₹1.23 Crore |
| **Total Wealth Gain** | ₹75.91 Lakh | ₹97.70 Lakh | ₹1.30 Crore | ₹1.80 Crore |
| **Terminal Maturity Value** | **₹99.91 Lakh** | **₹1.37 Crore** | **₹1.99 Crore** | **₹3.03 Crore** |
| **Wealth Multiplier vs Flat SIP** | 1.00x | **1.37x** | **1.99x** | **3.03x** |

> **Key Takeaway:** A 10% annual Step-Up on a starting ₹10,000 SIP requires an additional ₹44.73 Lakh in total out-of-pocket savings over 20 years, but delivers nearly **₹1 Crore extra terminal wealth** compared to a flat SIP.

---

## 6. Indian Mutual Fund Taxation: Complete 2026 Rules

When you redeem your accumulated mutual fund units, your returns are classified and taxed as capital gains under the Indian Income Tax Act. The Finance Act introduced critical updates that every SIP investor must account for:

<div class="overflow-hidden border border-slate-200 rounded-2xl mb-8 shadow-sm">
<table class="min-w-full divide-y divide-slate-200 text-sm">
<thead class="bg-slate-50">
<tr>
<th scope="col" class="px-6 py-3.5 text-left font-bold text-slate-700 uppercase tracking-wider">Fund Asset Classification</th>
<th scope="col" class="px-6 py-3.5 text-left font-bold text-slate-700 uppercase tracking-wider">Qualifying Holding Period</th>
<th scope="col" class="px-6 py-3.5 text-left font-bold text-slate-700 uppercase tracking-wider">Short-Term Capital Gains (STCG)</th>
<th scope="col" class="px-6 py-3.5 text-left font-bold text-slate-700 uppercase tracking-wider">Long-Term Capital Gains (LTCG)</th>
</tr>
</thead>
<tbody class="bg-white divide-y divide-slate-200 text-slate-700">
<tr>
<td class="px-6 py-4 font-semibold text-emerald-700">Equity-Oriented Schemes<br><span class="text-xs text-slate-500 font-normal">(≥ 65% domestic equity holdings)</span></td>
<td class="px-6 py-4">More than 12 Months</td>
<td class="px-6 py-4"><strong>20% flat</strong><br><span class="text-xs text-slate-500">(Section 111A, plus cess)</span></td>
<td class="px-6 py-4"><strong>12.5% flat</strong><br><span class="text-xs text-slate-500">(Section 198 (formerly Section 112A), gains up to ₹1.25 Lakh/yr exempt)</span></td>
</tr>
<tr>
<td class="px-6 py-4 font-semibold text-emerald-700">Specified Debt Mutual Funds<br><span class="text-xs text-slate-500 font-normal">(≤ 35% equity holdings)</span></td>
<td class="px-6 py-4">N/A (Any duration)</td>
<td class="px-6 py-4" colspan="2">Taxed at investor's <strong>applicable marginal income tax slab rate</strong><br><span class="text-xs text-slate-500">(Section 50AA, no indexation benefit)</span></td>
</tr>
<tr>
<td class="px-6 py-4 font-semibold text-emerald-700">Hybrid Funds & Fund of Funds<br><span class="text-xs text-slate-500 font-normal">(35% to 65% equity allocation)</span></td>
<td class="px-6 py-4">More than 24 Months</td>
<td class="px-6 py-4">Investor's <strong>slab rate</strong><br><span class="text-xs text-slate-500">(Held ≤ 24 months)</span></td>
<td class="px-6 py-4"><strong>12.5% flat</strong><br><span class="text-xs text-slate-500">(Held > 24 months, no indexation)</span></td>
</tr>
</tbody>
</table>
</div>

### The Crucial FIFO Rule for SIP Redemptions

Unlike a lump-sum investment where the entire portfolio shares a single acquisition date, a SIP generates dozens or hundreds of individual purchase dates. Under Indian tax law, redemptions are evaluated strictly on a **First-In, First-Out (FIFO)** basis:
* The oldest mutual fund units purchased in your scheme are considered redeemed first.
* If you have been executing a monthly SIP for 5 years and redeem 20% of your accumulated units, those units correspond to the instalments made in Years 1 and 2.
* Because those specific units were purchased over 12 months prior, they qualify for the preferential **12.5% LTCG tax rate**, rather than the higher 20% STCG rate.

### Annual LTCG Tax Harvesting Strategy
Section 198 (formerly Section 112A) provides an **annual tax exemption of up to ₹1.25 Lakh** on long-term capital gains from equity-oriented mutual funds every financial year. Savvy investors redeem units with accumulated long-term gains of up to ₹1.25 Lakh every February or March, and immediately reinvest the proceeds back into the same scheme or another diversified equity fund. This legal tax harvesting strategy resets the acquisition cost basis higher, permanently eliminating tax liability on those gains and boosting final net wealth.

---

## 7. Psychological Traps That Destroy SIP Returns

Empirical data published by mutual fund registrars (CAMS and KFintech) consistently reveals a startling paradox: **the average investor's realised portfolio return is 3% to 5% lower than the fund's published benchmark return.** This performance drag is driven entirely by behavioral errors:

### Trap 1: Stopping SIPs During Market Crashes
When indices experience steep 20% to 30% corrections, panicked investors frequently cancel active SIP mandates to "protect capital." In reality, pausing or stopping a SIP during a crash subverts the very mathematical foundation of Rupee Cost Averaging. You stop buying precisely when units are selling at a steep discount.

### Trap 2: Waiting for the "Right Time" to Start
Investors often hold cash in savings accounts yielding 3% interest while waiting for a market correction to initiate their SIP. Over rolling 10-year windows, market timing attempts result in severe cash drag. Because equity markets spend the majority of their historical lifespan in upward trends, the cost of being out of the market almost universally exceeds the cost of entering at a temporary peak.

### Trap 3: Performance Chasing Across Sectors
Switching schemes every 12 to 18 months based on short-term return rankings destroys wealth through exit loads (typically 1% within 365 days), STCG taxation (20%), and the structural tendency to buy cyclical sectors (like IT, Pharma, or Infrastructure) at the peak of their valuation cycle.

### Trap 4: Staying in Regular Plans Instead of Direct Plans
Regular plans include an embedded distributor commission of **0.50% to 1.50% per annum** deducted directly from your scheme's daily NAV. Over a 25-year tenure on a ₹20,000 monthly SIP, this seemingly minor expense ratio differential compounds into a loss of **over ₹40 Lakh** paid to middlemen. Always choose **Direct-Growth** plans.

---

## 8. Frequently Asked Questions on SIPs in India

### What is the minimum amount required to start a SIP?
Most Asset Management Companies (AMCs) in India allow investors to start a monthly SIP with as little as **₹500 or ₹1,000 per month**. Select micro-SIP schemes allow contributions starting at ₹100 per month. There is no statutory upper limit.

### Can I pause my SIP if I face a temporary financial emergency?
Yes. Most fund platforms and AMC portals provide an automated **"Pause SIP"** facility. You can pause your monthly deductions for 1 to 6 consecutive months without penalty. Your accumulated corpus remains fully invested and earning market returns, and the deductions resume automatically once the pause window expires.

### What is the difference between Direct and Regular SIP plans?
Direct plans are purchased directly from the mutual fund company (via the AMC portal, MF Central, Zerodha Coin, Groww, etc.) without commission intermediaries. Regular plans carry ongoing distributor commissions paid from your fund's assets. Direct plans feature lower Total Expense Ratios (TER), resulting in higher daily NAVs and 10%–15% more wealth over 15 to 20 years.

### What is an OTM (One Time Mandate) and e-NACH?
An OTM is a one-time banking authorization registered with the National Payments Corporation of India (NPCI) via Net Banking or Debit Card. It permits mutual fund houses to automatically debit your verified bank account on your chosen SIP date without requiring manual OTP authorization each month.

### Is SIP money locked in for a specific duration?
No, except for **ELSS (Equity Linked Savings Scheme)** tax-saving funds, which carry a statutory **3-year lock-in period** from the date of *each individual instalment*. In standard open-ended equity, hybrid, or debt funds, you can redeem any part of your accumulated units at any time (subject to applicable exit loads if redeemed within 1 year).

### What happens if an instalment bounces due to insufficient funds?
Mutual fund houses do not levy penalties if a SIP instalment fails due to insufficient bank balance. However, your commercial bank may charge an ECS/NACH mandate bounce penalty (typically ₹250 to ₹500). If three consecutive monthly instalments bounce, the AMC will automatically terminate the SIP mandate, but your existing invested corpus remains intact.

### Does the specific date of the month (e.g., 1st vs 15th vs 28th) impact SIP returns?
Numerous historical backtests over 25 years of S&P BSE Sensex and Nifty 50 data show that **the choice of SIP date has zero statistically meaningful impact on 10-year or 20-year returns**. The difference between investing on the 1st, 10th, or 25th of the month is less than 0.1% annualised. Align your SIP date with 1 to 3 days after your salary credit date to maintain cash-flow discipline.

### Can I transition my accumulated SIP wealth into regular income during retirement?
Yes. Once you reach your target wealth goal or retirement age, you can transition from accumulation mode (SIP) to income mode using a **Systematic Withdrawal Plan (SWP)**. An SWP redeems a fixed monthly sum from your corpus for regular living expenses while leaving the remaining balance invested to continue compounding. Use our [SWP Calculator](/swp-calculator) to model this exact transition.

---

<div class="mt-12 bg-slate-50 p-6 rounded-2xl border border-slate-200">
<h3 class="text-xl font-bold text-slate-800 mb-4">Explore Related Financial Calculators &amp; Guides</h3>
<ul class="space-y-2 text-sm">
<li><a href="/sip-step-up-calculator" class="text-emerald-700 hover:underline font-semibold">Step-Up SIP Calculator</a>, See how 5% to 15% annual increments accelerate your wealth targets</li>
<li><a href="/swp-calculator" class="text-emerald-700 hover:underline font-semibold">SWP Calculator Guide</a>, Master tax-efficient retirement withdrawals and pension modeling</li>
<li><a href="/retirement-calculator" class="text-emerald-700 hover:underline font-semibold">Retirement Calculator</a>, Plan your full lifecycle from monthly accumulation to monthly pension</li>
<li><a href="/my-first-crore-calculator" class="text-emerald-700 hover:underline font-semibold">1 Crore SIP Calculator</a>, Discover the exact monthly SIP required to reach ₹1 Crore</li>
<li><a href="/lumpsum-calculator" class="text-emerald-700 hover:underline font-semibold">Lumpsum Calculator</a>, Compare SIP growth against one-time capital compounding</li>
<li><a href="/compound-interest-calculator" class="text-emerald-700 hover:underline font-semibold">Compound Interest Calculator</a>, Model compounding frequency across daily, monthly &amp; annual periods</li>
<li><a href="/cagr-calculator" class="text-emerald-700 hover:underline font-semibold">CAGR Calculator</a>, Calculate annualised compound returns across mutual funds and stocks</li>
<li><a href="/resource/comparison/mutual-fund-tax-2026" class="text-emerald-700 hover:underline font-semibold">Mutual Fund Tax Rules 2026</a>, Master Section 198 (formerly Section 112A) LTCG, STCG, and tax harvesting strategies</li>
<li><a href="/" class="text-emerald-700 hover:underline font-semibold">Dual SIP &amp; SWP Planner</a>, Simulate your complete financial accumulation and withdrawal timeline together</li>
</ul>
</div>

<div class="mt-12 not-prose rounded-3xl overflow-hidden border border-emerald-200/90 shadow-card bg-gradient-to-br from-emerald-50 via-white to-teal-50/60 p-8 sm:p-10 text-center text-slate-900">
  <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold uppercase tracking-wider mb-4 border border-emerald-200">
    ⚡ Instant Zero-Latency Simulation
  </div>
  <h2 class="text-2xl sm:text-3xl font-extrabold mb-3 tracking-tight text-slate-900">Simulate Your Wealth Projection Now</h2>
  <p class="text-slate-600 mb-7 max-w-xl mx-auto text-sm sm:text-base leading-relaxed font-medium">Use the interactive slider controls above to model your monthly investment, annual step-up percentage, and expected CAGR. View complete amortization tables and export professional PDF reports instantly.</p>
  <a href="#calculator-section"
     class="inline-flex items-center gap-2 px-8 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-card shadow-emerald-600/20 transition-all duration-200 text-sm sm:text-base cursor-pointer">
    Calculate My SIP Returns Now
    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M13 7l5 5m0 0l-5 5m5-5H6"/></svg>
  </a>
</div>
