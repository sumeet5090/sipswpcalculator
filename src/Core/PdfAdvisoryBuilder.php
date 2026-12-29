<?php

declare(strict_types=1);

namespace Core;

/**
 * PdfAdvisoryBuilder
 * Computes CA & SEBI advisor decision-support metrics for PDF reports:
 * - Section 198 (Income-tax Act, 2025) post-tax realization & annual tax-harvest headroom
 * - Inflation-adjusted purchasing power & 1-year delay cost
 * - SWP initial withdrawal rate & horizon survival verdict
 * - 3-scenario (-2% / Base / +2%) return sensitivity table
 */
final class PdfAdvisoryBuilder
{
    private CurrencyFormatterInterface $formatter;

    public function __construct(CurrencyFormatterInterface $formatter)
    {
        $this->formatter = $formatter;
    }

    /**
     * Build full server-verified advisory metrics and 3-scenario sensitivity for core SIP/SWP/Lumpsum modes.
     *
     * @param InvestmentCalculator $calculator
     * @param InvestmentInputs $inputs
     * @param list<array<string, mixed>> $combined
     * @return array{advisory_metrics: array<string, mixed>, sensitivity_scenarios: list<array<string, mixed>>}
     */
    public function buildForCore(
        InvestmentCalculator $calculator,
        InvestmentInputs $inputs,
        array $combined
    ): array {
        $lastRow = !empty($combined) ? $combined[count($combined) - 1] : [];
        $serverInvested = (float) ($lastRow['cumulative_invested'] ?? 0.0);
        $serverWithdrawn = (float) ($lastRow['cumulative_withdrawals'] ?? 0.0);
        $serverCorpus = (float) ($lastRow['combined_total'] ?? 0.0);
        $ltcgTax = (float) ($lastRow['ltcg_tax'] ?? 0.0);
        $postTaxCorpus = (float) ($lastRow['post_tax_total'] ?? max(0.0, $serverCorpus - $ltcgTax));

        $hasSwp = $inputs->isSwpEnabled() || $inputs->getSwpYears() > 0 || $inputs->getSwpWithdrawal() > 0.0;
        $totalYears = $hasSwp ? ($inputs->getYears() + $inputs->getSwpYears()) : $inputs->getYears();
        $totalYears = max(1, $totalYears);

        $inflationRate = $inputs->getInflation();
        $realCorpus = InvestmentCalculator::calculateInflationDiscount($serverCorpus, $totalYears, $inflationRate);

        $delayCost = ($inputs->getYears() > 1 && $inputs->getSip() > 0.0)
            ? $calculator->calculateDelayCost($inputs)
            : 0.0;

        $swpSummary = $this->evaluateSwpSustainability($inputs, $combined, $hasSwp);

        $advisoryMetrics = [
            'ltcg_tax'             => $this->formatter->format($ltcgTax),
            'post_tax_corpus'      => $this->formatter->format($postTaxCorpus),
            'real_corpus'          => $this->formatter->format($realCorpus),
            'inflation_rate'       => number_format($inflationRate, 1) . '%',
            'total_years'          => $totalYears,
            'delay_cost'           => $delayCost > 0.0 ? $this->formatter->format($delayCost) : null,
            'has_swp'              => $hasSwp,
            'swp_initial_rate_pct' => $swpSummary['swp_initial_rate_pct'],
            'swp_status'           => $swpSummary['swp_status'],
            'swp_status_tone'      => $swpSummary['swp_status_tone'],
            'tax_harvest_note'     => $hasSwp
                ? 'Annual ₹1.25L Sec 198 exemption applies per FY of SWP'
                : 'Annual ₹1.25L Sec 198 reset shelters up to ₹16,250/yr per PAN',
        ];

        $sensitivity = $this->buildSensitivityScenarios($calculator, $inputs, $hasSwp);

        return [
            'advisory_metrics'      => $advisoryMetrics,
            'sensitivity_scenarios' => $sensitivity,
        ];
    }

    /**
     * Derive lightweight tax and inflation advisory metrics when PdfReportTemplate::render()
     * is called directly without precomputed GeneratePdfAction sensitivity context.
     *
     * @param array<string, mixed> $inputs
     * @return array<string, mixed>
     */
    public function buildFallbackFromInputs(array $inputs): array
    {
        $rawInvested = (float) ($inputs['raw_invested'] ?? 0.0);
        $rawCorpus = (float) ($inputs['raw_corpus'] ?? 0.0);
        $rawWithdrawn = (float) ($inputs['raw_withdrawn'] ?? 0.0);
        $inflationRate = (float) ($inputs['inflation'] ?? 0.0);
        $hasSwp = array_key_exists('has_swp', $inputs)
            ? (bool) $inputs['has_swp']
            : ((int) ($inputs['swp_years'] ?? 0) > 0 || (float) ($inputs['swp_withdrawal'] ?? 0) > 0);
        $years = max(1, (int) ($inputs['years'] ?? 10) + ($hasSwp ? (int) ($inputs['swp_years'] ?? 0) : 0));

        $combined = is_array($inputs['combined_results'] ?? null) ? $inputs['combined_results'] : [];
        $lastRow = !empty($combined) ? $combined[count($combined) - 1] : [];

        if (isset($lastRow['ltcg_tax'], $lastRow['post_tax_total'])) {
            $ltcgTax = (float) $lastRow['ltcg_tax'];
            $postTaxCorpus = (float) $lastRow['post_tax_total'];
        } else {
            $gains = max(0.0, ($rawCorpus + $rawWithdrawn) - $rawInvested);
            $ltcgTax = max(0.0, $gains - InvestmentInputs::DEFAULT_LTCG_EXEMPTION) * InvestmentInputs::DEFAULT_LTCG_TAX_RATE;
            $postTaxCorpus = max(0.0, $rawCorpus - $ltcgTax);
        }

        $realCorpus = InvestmentCalculator::calculateInflationDiscount($rawCorpus, $years, $inflationRate);

        $swpRatePct = null;
        $swpStatus = null;
        $swpTone = 'positive';
        if ($hasSwp) {
            $swpW = (float) ($inputs['swp_withdrawal'] ?? 0.0);
            $startCorpus = (float) ($inputs['lumpsum'] ?? 0.0);
            if ($startCorpus <= 0.0 && $rawInvested > 0.0) {
                $startCorpus = $rawInvested;
            }
            if ($startCorpus > 0.0 && $swpW > 0.0) {
                $swpRatePct = number_format((($swpW * 12.0) / $startCorpus) * 100.0, 2) . '%';
            }
            $swpYears = max(1, (int) ($inputs['swp_years'] ?? $inputs['years'] ?? 10));
            $swpStatus = ($rawCorpus > 0.0)
                ? "Sustained {$swpYears}-Yr Horizon"
                : 'Corpus Exhausted Before End';
            $swpTone = ($rawCorpus > 0.0) ? 'positive' : 'warning';
        }

        return [
            'ltcg_tax'             => $this->formatter->format($ltcgTax),
            'post_tax_corpus'      => $this->formatter->format($postTaxCorpus),
            'real_corpus'          => $this->formatter->format($realCorpus),
            'inflation_rate'       => number_format($inflationRate, 1) . '%',
            'total_years'          => $years,
            'delay_cost'           => null,
            'has_swp'              => $hasSwp,
            'swp_initial_rate_pct' => $swpRatePct,
            'swp_status'           => $swpStatus,
            'swp_status_tone'      => $swpTone,
            'tax_harvest_note'     => $hasSwp
                ? 'Annual ₹1.25L Sec 198 exemption applies per FY of SWP'
                : 'Annual ₹1.25L Sec 198 reset shelters up to ₹16,250/yr per PAN',
        ];
    }

    /**
     * @param InvestmentInputs $inputs
     * @param list<array<string, mixed>> $combined
     * @return array{swp_initial_rate_pct: ?string, swp_status: ?string, swp_status_tone: string}
     */
    private function evaluateSwpSustainability(
        InvestmentInputs $inputs,
        array $combined,
        bool $hasSwp
    ): array {
        if (!$hasSwp || $inputs->getSwpWithdrawal() <= 0.0 || $inputs->getSwpYears() <= 0) {
            return [
                'swp_initial_rate_pct' => null,
                'swp_status'           => null,
                'swp_status_tone'      => 'positive',
            ];
        }

        $sipYears = $inputs->getYears();
        $phase2StartCorpus = $inputs->getStartingCorpus() > 0.0
            ? $inputs->getStartingCorpus()
            : $inputs->getLumpsum();

        if ($sipYears > 0 && isset($combined[$sipYears - 1])) {
            $phase2StartCorpus = (float) ($combined[$sipYears - 1]['combined_total'] ?? $phase2StartCorpus);
        }

        $annualSwpYr1 = $inputs->getSwpWithdrawal() * 12.0;
        $swpRatePct = $phase2StartCorpus > 0.0
            ? number_format(($annualSwpYr1 / $phase2StartCorpus) * 100.0, 2) . '%'
            : null;

        $depletedYear = null;
        $swpStartYear = $sipYears + 1;
        foreach ($combined as $row) {
            $yr = (int) ($row['year'] ?? 0);
            if ($yr >= $swpStartYear && (float) ($row['combined_total'] ?? 0.0) <= 0.0) {
                $depletedYear = $yr;
                break;
            }
        }

        if ($depletedYear !== null) {
            return [
                'swp_initial_rate_pct' => $swpRatePct,
                'swp_status'           => "Depletes in Year {$depletedYear}",
                'swp_status_tone'      => 'warning',
            ];
        }

        return [
            'swp_initial_rate_pct' => $swpRatePct,
            'swp_status'           => "Sustained Full {$inputs->getSwpYears()}-Yr Horizon",
            'swp_status_tone'      => 'positive',
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function buildSensitivityScenarios(
        InvestmentCalculator $calculator,
        InvestmentInputs $inputs,
        bool $hasSwp
    ): array {
        $baseRate = $inputs->getRate();
        $baseSwpRate = $inputs->getSwpRate();

        $configs = [
            ['label' => 'Conservative (-2%)', 'delta' => -2.0, 'is_base' => false],
            ['label' => 'Base Plan', 'delta' => 0.0, 'is_base' => true],
            ['label' => 'Optimistic (+2%)', 'delta' => 2.0, 'is_base' => false],
        ];

        $scenarios = [];
        foreach ($configs as $cfg) {
            $delta = $cfg['delta'];
            $testRate = max(1.0, min(30.0, $baseRate + $delta));
            $testSwpRate = max(1.0, min(30.0, $baseSwpRate + $delta));

            $scenarioInputs = InvestmentInputs::fromValues(
                $inputs->getSip(),
                $inputs->getYears(),
                $testRate,
                $inputs->getStepup(),
                $inputs->isSwpEnabled(),
                $inputs->getSwpWithdrawal(),
                $inputs->getSwpStepup(),
                $inputs->getSwpYears(),
                $inputs->getLumpsum(),
                $testSwpRate,
                $inputs->getInflation(),
                $inputs->getLtcgExemption(),
                $inputs->getLtcgTaxRate(),
                $inputs->getStartingCorpus()
            );

            $rows = $calculator->calculate($scenarioInputs);
            $last = !empty($rows) ? $rows[count($rows) - 1] : [];
            $invested = (float) ($last['cumulative_invested'] ?? 0.0);
            $withdrawn = (float) ($last['cumulative_withdrawals'] ?? 0.0);
            $corpus = (float) ($last['combined_total'] ?? 0.0);
            $postTax = (float) ($last['post_tax_total'] ?? $corpus);

            $rateLabel = ($hasSwp && $inputs->getYears() > 0 && abs($testRate - $testSwpRate) > 0.05)
                ? number_format($testRate, 1) . '% / ' . number_format($testSwpRate, 1) . '%'
                : number_format($hasSwp && $inputs->getYears() === 0 ? $testSwpRate : $testRate, 1) . '% p.a.';

            $scenarios[] = [
                'label'      => $cfg['label'],
                'is_base'    => $cfg['is_base'],
                'rate_label' => $rateLabel,
                'invested'   => $this->formatter->format($invested),
                'withdrawn'  => $this->formatter->format($withdrawn),
                'corpus'     => $this->formatMoneySafe($corpus, $hasSwp),
                'post_tax'   => $this->formatter->format($postTax),
            ];
        }

        return $scenarios;
    }

    private function formatMoneySafe(float $corpus, bool $hasSwp): string
    {
        $formatted = $this->formatter->format($corpus);
        if ($hasSwp && $corpus <= 0.0) {
            return $formatted . ' (Depleted)';
        }
        return $formatted;
    }

    /**
     * Returns mode-appropriate CA & SEBI advisor review checklist items.
     *
     * @return list<array{title: string, detail: string}>
     */
    public function getActionPlan(string $calcType, bool $hasSwp = false): array
    {
        return match ($calcType) {
            'fd' => [
                ['title' => 'TDS Threshold Check (Sec 194A)', 'detail' => 'Verify Form 15G/15H eligibility and ₹40,000 (₹50,000 senior citizen) bank-wise annual TDS limit.'],
                ['title' => 'Post-Tax Yield Comparison', 'detail' => 'At 20%–30% tax slabs, compare post-tax FD yield against Arbitrage or Equity SWP (₹1,25,000 LTCG exempt/yr).'],
                ['title' => 'DICGC & Liquidity Ladder', 'detail' => 'Ensure per-bank exposure aligns with ₹5 Lakh DICGC cover and stagger maturities to match cash needs.'],
                ['title' => 'Nomination & Maturity Review', 'detail' => 'Confirm bank nomination status and set auto-renewal vs. payout preference prior to maturity.'],
            ],
            'emi' => [
                ['title' => 'Prepayment & Tenure Reduction', 'detail' => 'Paying 1 extra EMI/year or 5% annual prepayment significantly cuts total interest outgo.'],
                ['title' => 'Income Tax Deduction Audit', 'detail' => 'Check Section 24(b) housing interest (₹2L Old Regime) and Section 80C principal eligibility before filing.'],
                ['title' => 'Repo-Link Spread Benchmarking', 'detail' => 'Review current lender spread vs. external benchmark (EBLR/RLLR) for potential refinance savings.'],
                ['title' => 'Term Insurance Protection', 'detail' => 'Ensure outstanding loan principal is covered by pure term life insurance.'],
            ],
            'ppf', 'epf' => [
                ['title' => 'EEE Tax Ceiling Verification', 'detail' => 'Track ₹1.50L/yr PPF cap and ₹2.50L/yr Employee EPF+VPF interest tax-free threshold.'],
                ['title' => 'Before-5th Deposit Timing', 'detail' => 'Deposit PPF contributions before the 5th of each month (or April 1–5 annually) to maximise interest.'],
                ['title' => 'UAN / KYC & Nominee Check', 'detail' => 'Verify Aadhaar-PAN seeding, e-nomination, and single UAN consolidation across employers.'],
                ['title' => 'Asset Allocation Balance', 'detail' => 'Pair sovereign debt accumulation with equity SIPs to protect long-term real purchasing power.'],
            ],
            'nps' => [
                ['title' => 'Section 80CCD Tax Optimisation', 'detail' => 'Verify 80CCD(1B) ₹50,000 (Old Regime) and corporate 80CCD(2) employer match (up to 14% under New Regime).'],
                ['title' => 'Tier-1 Asset Choice Review', 'detail' => 'Review Active vs. Auto lifecycle equity allocation (up to 75%) relative to years remaining to age 60.'],
                ['title' => 'Exit & Annuity Planning', 'detail' => 'Model 60% tax-free lump sum under Section 10(12A) vs. 40% taxable ASP annuity pension stream.'],
                ['title' => 'PRAN Nominee Audit', 'detail' => 'Confirm Tier-1 nominee details and bank mandate prior to superannuation exit.'],
            ],
            'income_tax' => [
                ['title' => 'Regime Selection Reconciliation', 'detail' => 'Compare Old vs. FY 2025-26 New Regime slabs alongside Form 16, AIS, and TIS before ITR filing.'],
                ['title' => 'HRA & Deduction Substantiation', 'detail' => 'Retain rent receipts, landlord PAN (if rent > ₹1L/yr), and Section 80C/80D proofs for Old Regime claims.'],
                ['title' => 'Employer 80CCD(2) Optimisation', 'detail' => 'Evaluate corporate NPS routing to lower taxable salary legally under the New Tax Regime.'],
                ['title' => 'Advance Tax & Self-Assessment', 'detail' => 'Check quarterly advance tax instalments (Jun/Sep/Dec/Mar) to avoid Section 234B/234C interest.'],
            ],
            'tax_harvest' => [
                ['title' => 'Oldest-Shares-First (FIFO) Execution', 'detail' => 'Redeem/switch only units held >12 months (equity) to qualify for ₹1,25,000/yr exemption under Sec 198.'],
                ['title' => 'Exit-Load & T+1 Settlement Window', 'detail' => 'Confirm 365-day AMC exit-load expiry and execute before March 28 to settle within the current FY.'],
                ['title' => 'Multi-PAN Household Split', 'detail' => 'Track realised LTCG separately across Self, Spouse, Parent, and HUF PANs in AIS before booking gains.'],
                ['title' => 'Re-Deployment Discipline', 'detail' => 'Reinvest harvested proceeds into Direct Growth plans without altering target asset allocation.'],
            ],
            'gratuity' => [
                ['title' => '5-Year Vesting Verification', 'detail' => 'Confirm continuous service >= 4 years 240 days (or 5 years) under Section 4(1) of the Payment of Gratuity Act.'],
                ['title' => 'Section 10(10) Exemption Limit', 'detail' => 'Verify cumulative lifetime tax-free ceiling (₹20,00,000) across prior and current employers.'],
                ['title' => 'Basic + DA Salary Definition', 'detail' => 'Reconcile last-drawn Basic + DA against CTC structure and employer trust rules (26-day vs. 30-day divisor).'],
                ['title' => 'Redeployment & Retirement Roll-In', 'detail' => 'Ear-mark tax-exempt settlement directly into your Retirement Bucket 1 cash cushion or SWP corpus.'],
            ],
            default => $hasSwp ? [
                ['title' => 'Sequence-of-Returns Cash Cushion', 'detail' => 'Maintain 24–36 months of upcoming SWP payouts in Liquid/Arbitrage funds to avoid selling equity in crashes.'],
                ['title' => 'Annual Tax-Efficient SWP Drawdown', 'detail' => 'Use the ₹1,25,000/yr equity LTCG exemption under Section 198, Income-tax Act, 2025 per PAN.'],
                ['title' => 'Inflation Step-Up & SWR Check', 'detail' => 'Monitor annual withdrawal rate vs. portfolio return during annual review to prevent early depletion.'],
                ['title' => 'Direct Plan & Nominee Hygiene', 'detail' => 'Verify Direct vs. Regular TER spread, bank mandate, and joint/nominee registration across folios.'],
            ] : [
                ['title' => 'Goal & Horizon Alignment', 'detail' => 'Confirm investment tenure, emergency cash buffer (6+ months), and term/health insurance before SIP start.'],
                ['title' => 'Plan & Execution Hygiene', 'detail' => 'Verify KYC compliance, Direct vs. Regular plan expense ratio, and nominee registration across all folios.'],
                ['title' => 'Annual Tax-Harvest Check (March)', 'detail' => 'Utilise the ₹1,25,000/yr equity LTCG exemption per PAN under Section 198, Income-tax Act, 2025.'],
                ['title' => 'Appraisal Step-Up Discipline', 'detail' => 'Escalate SIP annually alongside income growth and review asset allocation once every 12 months.'],
            ],
        };
    }
}
