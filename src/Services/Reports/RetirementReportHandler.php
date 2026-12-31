<?php

declare(strict_types=1);

namespace Services\Reports;

use Core\Inputs\GratuityInputs;
use Core\Inputs\NpsInputs;
use Core\Inputs\PostRetirementInputs;
use Core\Math\GratuityEngine;
use Core\Math\NpsEngine;
use Core\Math\PostRetirementEngine;

/**
 * Report handler for Gratuity, NPS, and Post-Retirement calculators.
 */
final class RetirementReportHandler extends AbstractSpecializedReportHandler
{
    public function getSupportedTypes(): array
    {
        return ['gratuity', 'nps', 'post_retirement'];
    }

    public function resolveFilename(string $calculatorType, string $extension = 'csv'): string
    {
        $ext = ltrim($extension, '.');
        return match ($calculatorType) {
            'gratuity'        => "Gratuity_Statutory_Schedule.{$ext}",
            'nps'             => "NPS_Tier1_Pension_Schedule.{$ext}",
            'post_retirement' => "Post_Retirement_Drawdown_Plan.{$ext}",
            default           => "SIP_SWP_Yearly_Report.{$ext}",
        };
    }

    public function buildCsv(string $calculatorType, array $post, string $symbol): array
    {
        $filename = $this->resolveFilename($calculatorType, 'csv');

        return match ($calculatorType) {
            'gratuity' => $this->buildGratuityCsv($post, $symbol, $filename),
            'nps'      => $this->buildNpsCsv($post, $symbol, $filename),
            default    => $this->buildPostRetirementCsv($post, $symbol, $filename),
        };
    }

    public function buildPdfContext(string $calculatorType, array $post, string $symbol): array
    {
        return match ($calculatorType) {
            'gratuity' => $this->buildGratuityPdf($post, $symbol),
            'nps'      => $this->buildNpsPdf($post, $symbol),
            default    => $this->buildPostRetirementPdf($post, $symbol),
        };
    }

    /**
     * @param array<string, mixed> $post
     * @return array{headers: list<string>, rows: list<list<int|float|string>>, filename: string}
     */
    private function buildGratuityCsv(array $post, string $symbol, string $filename): array
    {
        $inputs = $this->parseGratuityInputs($post);
        $res = GratuityEngine::calculate(
            $inputs->getMonthlySalary(),
            $inputs->getTenureYears(),
            $inputs->getTenureMonths(),
            $inputs->isCoveredByAct()
        );

        $rows = [];
        foreach ($res['schedule'] as $row) {
            $rows[] = [
                $row['year'],
                $row['accrued_amount'],
                $row['is_vested'] ? 'Vested' : 'Not Vested',
                $row['tax_exempt'],
                $row['taxable'],
            ];
        }

        return [
            'headers'  => [
                'Year',
                "Accrued Gratuity ({$symbol})",
                'Vesting Status',
                "Tax-Exempt Sec 10(10) ({$symbol})",
                "Taxable Gratuity ({$symbol})",
            ],
            'rows'     => $rows,
            'filename' => $filename,
        ];
    }

    /**
     * @param array<string, mixed> $post
     * @return array{headers: list<string>, rows: list<list<int|float|string>>, filename: string}
     */
    private function buildNpsCsv(array $post, string $symbol, string $filename): array
    {
        $inputs = $this->parseNpsInputs($post);
        $res = NpsEngine::calculate(
            $inputs->getMonthlyContribution(),
            $inputs->getCurrentAge(),
            $inputs->getRetirementAge(),
            $inputs->getExpectedReturnRate(),
            $inputs->getAnnuityPercent(),
            $inputs->getAnnuityReturnRate()
        );

        $rows = [];
        foreach ($res['schedule'] as $row) {
            $rows[] = [
                $row['year'],
                $row['age'],
                $row['invested'],
                $row['interest'],
                $row['balance'],
                $row['lump_sum_share'],
                $row['annuity_share'],
            ];
        }

        return [
            'headers'  => [
                'Year',
                'Age',
                "Cumulative Invested ({$symbol})",
                "Compounding Gains ({$symbol})",
                "Total Corpus ({$symbol})",
                "Tax-Free Lump Sum ({$symbol})",
                "Annuity Corpus ({$symbol})",
            ],
            'rows'     => $rows,
            'filename' => $filename,
        ];
    }

    /**
     * @param array<string, mixed> $post
     * @return array{headers: list<string>, rows: list<list<int|float|string>>, filename: string}
     */
    private function buildPostRetirementCsv(array $post, string $symbol, string $filename): array
    {
        $inputs = $this->parsePostRetirementInputs($post);
        $res = PostRetirementEngine::calculate(
            $inputs->getExistingCorpus(),
            $inputs->getGratuityLumpSum(),
            $inputs->getNpsLumpSum(),
            $inputs->getGuaranteedPension(),
            $inputs->getMonthlyExpense(),
            $inputs->getExpectedReturn(),
            $inputs->getInflationRate(),
            $inputs->getCurrentAge(),
            $inputs->getPlanningHorizonYears()
        );

        $rows = [];
        foreach ($res['schedule'] as $row) {
            $rows[] = [
                $row['year'],
                $row['age'],
                $row['opening_balance'],
                $row['annual_living_expense'],
                $row['annual_pension_received'],
                $row['annual_swp_drawn'],
                $row['growth_earned'],
                $row['closing_balance'],
            ];
        }

        return [
            'headers'  => [
                'Year',
                'Age',
                "Opening Balance ({$symbol})",
                "Annual Living Expense ({$symbol})",
                "Guaranteed Pension ({$symbol})",
                "Net SWP Drawn ({$symbol})",
                "Portfolio Growth ({$symbol})",
                "Closing Balance ({$symbol})",
            ],
            'rows'     => $rows,
            'filename' => $filename,
        ];
    }

    /**
     * @param array<string, mixed> $post
     * @return array<string, mixed>
     */
    private function buildGratuityPdf(array $post, string $symbol): array
    {
        $inputs = $this->parseGratuityInputs($post);
        $res = GratuityEngine::calculate(
            $inputs->getMonthlySalary(),
            $inputs->getTenureYears(),
            $inputs->getTenureMonths(),
            $inputs->isCoveredByAct()
        );

        $headers = ['Year', 'Accrued Gratuity', 'Vesting', 'Sec 10(10) Exempt', 'Taxable Share'];
        $rows = array_map(fn($r) => [
            'Year ' . $r['year'],
            $this->formatMoney($r['accrued_amount'], $symbol),
            $r['is_vested'] ? 'Vested' : 'Unvested',
            $this->formatMoney($r['tax_exempt'], $symbol),
            $this->formatMoney($r['taxable'], $symbol),
        ], $res['schedule']);

        return [
            'years'                 => max(1, $res['effective_years']),
            'has_swp'               => true,
            'doc_title'             => 'Statutory Gratuity Valuation Report',
            'doc_subtitle'          => 'Payment of Gratuity Act, 1972 & Section 10(10) Exemption Analysis',
            'proposal_prefix'       => 'GRT-',
            'summary_invested'      => $this->formatMoney($res['monthly_salary'], $symbol),
            'summary_interest'      => $this->formatMoney($res['tax_exempt_amount'], $symbol),
            'summary_withdrawn'     => $this->formatMoney($res['taxable_amount'], $symbol),
            'summary_corpus'        => $this->formatMoney($res['gratuity_amount'], $symbol),
            'raw_invested'          => $res['monthly_salary'],
            'raw_corpus'            => $res['gratuity_amount'],
            'raw_withdrawn'         => 0.0,
            'multiplier_override'   => $res['is_eligible'] ? 'Vested (5+ Yrs)' : 'Not Vested (<5 Yrs)',
            'kpi_labels'            => [
                'invested'   => 'Last Drawn Basic + DA',
                'returns'    => 'Tax-Exempt Gratuity',
                'withdrawn'  => 'Taxable Gratuity',
                'corpus'     => 'Total Gratuity Payable',
                'multiplier' => 'Vesting Status',
            ],
            'config_badge'          => 'Statutory Service Parameters',
            'config_rows'           => [
                ['l1' => 'Last Drawn Basic + DA:', 'v1' => $this->formatMoney($res['monthly_salary'], $symbol), 'l2' => 'Act Coverage:', 'v2' => $res['is_covered_by_act'] ? 'Covered (15/26 Formula)' : 'Not Covered (15/30)'],
                ['l1' => 'Service Tenure:', 'v1' => "{$res['tenure_years']} Yrs {$res['tenure_months']} Mos", 'l2' => 'Effective Rounded Yrs:', 'v2' => $res['effective_years'] . ' Years'],
            ],
            'has_inflation_callout' => false,
            'table_html'            => $this->buildHtmlTable($headers, $rows, [
                'TOTAL / END',
                $this->formatMoney($res['gratuity_amount'], $symbol),
                $res['is_eligible'] ? 'Vested' : 'Unvested',
                $this->formatMoney($res['tax_exempt_amount'], $symbol),
                $this->formatMoney($res['taxable_amount'], $symbol),
            ]),
        ];
    }

    /**
     * @param array<string, mixed> $post
     * @return array<string, mixed>
     */
    private function buildNpsPdf(array $post, string $symbol): array
    {
        $inputs = $this->parseNpsInputs($post);
        $res = NpsEngine::calculate(
            $inputs->getMonthlyContribution(),
            $inputs->getCurrentAge(),
            $inputs->getRetirementAge(),
            $inputs->getExpectedReturnRate(),
            $inputs->getAnnuityPercent(),
            $inputs->getAnnuityReturnRate()
        );

        $headers = ['Year', 'Age', 'Invested', 'Total Corpus', '60% Lump Sum', 'Annuity Share'];
        $rows = array_map(fn($r) => [
            'Year ' . $r['year'],
            (string) $r['age'],
            $this->formatMoney($r['invested'], $symbol),
            $this->formatMoney($r['balance'], $symbol),
            $this->formatMoney($r['lump_sum_share'], $symbol),
            $this->formatMoney($r['annuity_share'], $symbol),
        ], $res['schedule']);

        return [
            'years'                 => $res['tenure_years'],
            'has_swp'               => true,
            'doc_title'             => 'NPS Tier-1 Wealth & Pension Report',
            'doc_subtitle'          => 'PFRDA Superannuation Exit Split & Monthly Annuity Cashflow',
            'proposal_prefix'       => 'NPS-',
            'summary_invested'      => $this->formatMoney($res['total_invested'], $symbol),
            'summary_interest'      => $this->formatMoney($res['total_interest'], $symbol),
            'summary_withdrawn'     => $this->formatMoney($res['lump_sum_amount'], $symbol),
            'summary_corpus'        => $this->formatMoney($res['monthly_pension'], $symbol) . ' / mo',
            'raw_invested'          => $res['total_invested'],
            'raw_corpus'            => $res['total_corpus'],
            'raw_withdrawn'         => 0.0,
            'multiplier_override'   => $res['total_invested'] > 0
                ? number_format($res['total_corpus'] / $res['total_invested'], 2) . 'x'
                : '1.00x',
            'kpi_labels'            => [
                'invested'   => 'Total Invested',
                'returns'    => 'Compounding Gains',
                'withdrawn'  => 'Tax-Free Lump Sum',
                'corpus'     => 'Monthly Pension',
                'multiplier' => 'Wealth Multiplier',
            ],
            'config_badge'          => 'NPS Tier-1 Parameters',
            'config_rows'           => [
                ['l1' => 'Monthly Contribution:', 'v1' => $this->formatMoney($res['monthly_contribution'], $symbol), 'l2' => 'Investment Horizon:', 'v2' => "Age {$res['current_age']} → {$res['retirement_age']} ({$res['tenure_years']} Yrs)"],
                ['l1' => 'Expected Return:', 'v1' => $res['expected_return_rate'] . '% p.a.', 'l2' => 'Annuity Allocation:', 'v2' => "{$res['annuity_percent']}% @ {$res['annuity_return_rate']}%"],
                ['l1' => 'Total Corpus at Exit:', 'v1' => $this->formatMoney($res['total_corpus'], $symbol), 'l2' => 'Annuity Purchase:', 'v2' => $this->formatMoney($res['annuity_amount'], $symbol)],
            ],
            'has_inflation_callout' => false,
            'table_html'            => $this->buildHtmlTable($headers, $rows, [
                'TOTAL / END',
                (string) $res['retirement_age'],
                $this->formatMoney($res['total_invested'], $symbol),
                $this->formatMoney($res['total_corpus'], $symbol),
                $this->formatMoney($res['lump_sum_amount'], $symbol),
                $this->formatMoney($res['annuity_amount'], $symbol),
            ]),
        ];
    }

    /**
     * @param array<string, mixed> $post
     * @return array<string, mixed>
     */
    private function buildPostRetirementPdf(array $post, string $symbol): array
    {
        $inputs = $this->parsePostRetirementInputs($post);
        $res = PostRetirementEngine::calculate(
            $inputs->getExistingCorpus(),
            $inputs->getGratuityLumpSum(),
            $inputs->getNpsLumpSum(),
            $inputs->getGuaranteedPension(),
            $inputs->getMonthlyExpense(),
            $inputs->getExpectedReturn(),
            $inputs->getInflationRate(),
            $inputs->getCurrentAge(),
            $inputs->getPlanningHorizonYears()
        );

        $headers = ['Year', 'Age', 'Opening Balance', 'Living Expense', 'Pension', 'Net SWP', 'Closing Balance'];
        $rows = array_map(fn($r) => [
            'Year ' . $r['year'],
            (string) $r['age'],
            $this->formatMoney($r['opening_balance'], $symbol),
            $this->formatMoney($r['annual_living_expense'], $symbol),
            $this->formatMoney($r['annual_pension_received'], $symbol),
            $this->formatMoney($r['annual_swp_drawn'], $symbol),
            $this->formatMoney($r['closing_balance'], $symbol),
        ], $res['schedule']);

        $longevityText = $res['is_perpetual']
            ? 'Age 90+ (Perpetual)'
            : 'Age ' . ($res['depletion_age'] ?? 0) . ' (Yr ' . ($res['depletion_year'] ?? 0) . ')';

        return [
            'years'                 => $inputs->getPlanningHorizonYears(),
            'has_swp'               => true,
            'doc_title'             => 'Post-Retirement Asset Drawdown Report',
            'doc_subtitle'          => 'Multi-Stream Cashflow, SWR Sustainability & 3-Bucket Allocation',
            'proposal_prefix'       => 'RET-',
            'summary_invested'      => $this->formatMoney($res['total_initial_corpus'], $symbol),
            'summary_interest'      => $this->formatMoney($inputs->getGuaranteedPension(), $symbol) . ' / mo',
            'summary_withdrawn'     => $this->formatMoney($res['initial_monthly_swp'], $symbol) . ' / mo',
            'summary_corpus'        => $longevityText,
            'raw_invested'          => $res['total_initial_corpus'],
            'raw_corpus'            => $res['final_balance'],
            'raw_withdrawn'         => 0.0,
            'multiplier_override'   => sprintf('%.2f%% SWR', $res['initial_swr_percent']),
            'kpi_labels'            => [
                'invested'   => 'Starting Corpus',
                'returns'    => 'Guaranteed Pension',
                'withdrawn'  => 'Net Monthly SWP',
                'corpus'     => 'Portfolio Longevity',
                'multiplier' => 'Safe Withdrawal Rate',
            ],
            'config_badge'          => '3-Bucket Strategy & Drawdown Parameters',
            'config_rows'           => [
                ['l1' => 'Starting Corpus:', 'v1' => $this->formatMoney($res['total_initial_corpus'], $symbol), 'l2' => 'Year-1 Monthly Expense:', 'v2' => $this->formatMoney($inputs->getMonthlyExpense(), $symbol)],
                ['l1' => 'Return / Inflation:', 'v1' => "{$inputs->getExpectedReturn()}% / {$inputs->getInflationRate()}% p.a.", 'l2' => 'Horizon From Age:', 'v2' => "Age {$inputs->getCurrentAge()} ({$inputs->getPlanningHorizonYears()} Yrs)"],
                ['l1' => 'Bucket 1 (0–3Y Cash):', 'v1' => $this->formatMoney($res['bucket_1_cash'], $symbol), 'l2' => 'Bucket 2 / 3 Split:', 'v2' => $this->formatMoney($res['bucket_2_income'], $symbol) . ' / ' . $this->formatMoney($res['bucket_3_growth'], $symbol)],
            ],
            'has_inflation_callout' => true,
            'table_html'            => $this->buildHtmlTable($headers, $rows),
        ];
    }

    /**
     * @param array<string, mixed> $post
     */
    private function parseGratuityInputs(array $post): GratuityInputs
    {
        return new GratuityInputs(
            $this->readFloat($post, 'gratuity_salary', GratuityEngine::DEFAULT_MONTHLY_SALARY),
            $this->readInt($post, 'gratuity_years', GratuityEngine::DEFAULT_TENURE_YEARS),
            $this->readInt($post, 'gratuity_months', 0),
            $this->readBool($post, 'gratuity_covered', true)
        );
    }

    /**
     * @param array<string, mixed> $post
     */
    private function parseNpsInputs(array $post): NpsInputs
    {
        return new NpsInputs(
            $this->readFloat($post, 'nps_monthly_contribution', NpsEngine::DEFAULT_MONTHLY_CONTRIBUTION),
            $this->readInt($post, 'nps_current_age', NpsEngine::DEFAULT_CURRENT_AGE),
            $this->readInt($post, 'nps_retirement_age', NpsEngine::DEFAULT_RETIREMENT_AGE),
            $this->readFloat($post, 'nps_expected_return', NpsEngine::DEFAULT_EXPECTED_RETURN),
            $this->readFloat($post, 'nps_annuity_percent', NpsEngine::DEFAULT_ANNUITY_PERCENT),
            $this->readFloat($post, 'nps_annuity_rate', NpsEngine::DEFAULT_ANNUITY_RATE)
        );
    }

    /**
     * @param array<string, mixed> $post
     */
    private function parsePostRetirementInputs(array $post): PostRetirementInputs
    {
        return new PostRetirementInputs(
            $this->readFloat($post, 'post_ret_existing_corpus', PostRetirementEngine::DEFAULT_EXISTING_CORPUS),
            $this->readFloat($post, 'post_ret_gratuity', PostRetirementEngine::DEFAULT_GRATUITY_LUMP_SUM),
            $this->readFloat($post, 'post_ret_nps_lump_sum', PostRetirementEngine::DEFAULT_NPS_LUMP_SUM),
            $this->readFloat($post, 'post_ret_pension', PostRetirementEngine::DEFAULT_GUARANTEED_PENSION),
            $this->readFloat($post, 'post_ret_expense', PostRetirementEngine::DEFAULT_MONTHLY_EXPENSE),
            $this->readFloat($post, 'post_ret_return', PostRetirementEngine::DEFAULT_EXPECTED_RETURN),
            $this->readFloat($post, 'post_ret_inflation', PostRetirementEngine::DEFAULT_INFLATION_RATE),
            $this->readInt($post, 'post_ret_age', PostRetirementEngine::DEFAULT_CURRENT_AGE),
            $this->readInt($post, 'post_ret_horizon', PostRetirementEngine::DEFAULT_PLANNING_HORIZON_YEARS)
        );
    }
}
