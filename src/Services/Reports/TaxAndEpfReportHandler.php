<?php

declare(strict_types=1);

namespace Services\Reports;

use Core\Inputs\EpfInputs;
use Core\Inputs\IncomeTaxInputs;
use Core\Inputs\TaxHarvestInputs;
use Core\Math\EpfEngine;
use Core\Math\IncomeTaxEngine;
use Core\Math\TaxHarvestEngine;

/**
 * Report handler for EPF/VPF, LTCG Tax Harvesting, and Income Tax calculators.
 */
final class TaxAndEpfReportHandler extends AbstractSpecializedReportHandler
{
    public function getSupportedTypes(): array
    {
        return ['epf', 'tax_harvest', 'income_tax'];
    }

    public function resolveFilename(string $calculatorType, string $extension = 'csv'): string
    {
        $ext = ltrim($extension, '.');
        return match ($calculatorType) {
            'epf'         => "EPF_VPF_Maturity_Schedule.{$ext}",
            'tax_harvest' => "LTCG_Tax_Harvesting_Schedule.{$ext}",
            'income_tax'  => "Income_Tax_Regime_Comparison.{$ext}",
            default       => "SIP_SWP_Yearly_Report.{$ext}",
        };
    }

    public function buildCsv(string $calculatorType, array $post, string $symbol): array
    {
        $filename = $this->resolveFilename($calculatorType, 'csv');

        return match ($calculatorType) {
            'epf'         => $this->buildEpfCsv($post, $symbol, $filename),
            'tax_harvest' => $this->buildTaxHarvestCsv($post, $symbol, $filename),
            default       => $this->buildIncomeTaxCsv($post, $symbol, $filename),
        };
    }

    public function buildPdfContext(string $calculatorType, array $post, string $symbol): array
    {
        return match ($calculatorType) {
            'epf'         => $this->buildEpfPdf($post, $symbol),
            'tax_harvest' => $this->buildTaxHarvestPdf($post, $symbol),
            default       => $this->buildIncomeTaxPdf($post, $symbol),
        };
    }

    /**
     * @param array<string, mixed> $post
     * @return array{headers: list<string>, rows: list<list<int|float|string>>, filename: string}
     */
    private function buildEpfCsv(array $post, string $symbol, string $filename): array
    {
        $inputs = $this->parseEpfInputs($post);
        $res = EpfEngine::calculate(
            $inputs->getBasicSalary(),
            $inputs->getCurrentAge(),
            $inputs->getRetirementAge(),
            $inputs->getVpfPercent(),
            $inputs->getSalaryHike(),
            $inputs->getInterestRate(),
            $inputs->getCurrentBalance(),
            $inputs->isCapEps()
        );

        $rows = [];
        foreach ($res['schedule'] as $row) {
            $rows[] = [
                $row['year'],
                $row['age'],
                $row['opening_balance'],
                $row['employee_contribution'],
                $row['employer_contribution'],
                $row['interest_earned'],
                $row['closing_balance'],
            ];
        }

        return [
            'headers'  => [
                'Year',
                'Age',
                "Opening Balance ({$symbol})",
                "Employee + VPF ({$symbol})",
                "Employer EPF ({$symbol})",
                "EPFO Interest ({$symbol})",
                "Closing Balance ({$symbol})",
            ],
            'rows'     => $rows,
            'filename' => $filename,
        ];
    }

    /**
     * @param array<string, mixed> $post
     * @return array{headers: list<string>, rows: list<list<int|float|string>>, filename: string}
     */
    private function buildTaxHarvestCsv(array $post, string $symbol, string $filename): array
    {
        $inputs = $this->parseTaxHarvestInputs($post);
        $res = TaxHarvestEngine::calculate(
            $inputs->getPortfolioValue(),
            $inputs->getInvestedCost(),
            $inputs->getExpectedReturn(),
            $inputs->getHoldingYears(),
            $inputs->getGrandfatherFmv(),
            $inputs->isIncludeCess()
        );

        $rows = [];
        foreach ($res['schedule'] as $row) {
            $rows[] = [
                $row['year'],
                $row['gross_value'],
                $row['buy_hold_tax'],
                $row['harvested_this_year'],
                $row['harvested_exit_tax'],
                $row['tax_saved'],
                $row['net_harvested_wealth'],
            ];
        }

        return [
            'headers'  => [
                'Year',
                "Gross Portfolio Value ({$symbol})",
                "Buy & Hold LTCG Tax ({$symbol})",
                "Harvested Gains ({$symbol})",
                "Harvested Exit Tax ({$symbol})",
                "Annual Tax Saved ({$symbol})",
                "Net Post-Tax Wealth ({$symbol})",
            ],
            'rows'     => $rows,
            'filename' => $filename,
        ];
    }

    /**
     * @param array<string, mixed> $post
     * @return array{headers: list<string>, rows: list<list<int|float|string>>, filename: string}
     */
    private function buildIncomeTaxCsv(array $post, string $symbol, string $filename): array
    {
        $inputs = $this->parseIncomeTaxInputs($post);
        $res = IncomeTaxEngine::calculate(
            $inputs->getGrossSalary(),
            $inputs->getBasicSalary(),
            $inputs->getHraReceived(),
            $inputs->getRentPaid(),
            $inputs->isMetro(),
            $inputs->getSec80c(),
            $inputs->getSec80d(),
            $inputs->getNps80ccd1b(),
            $inputs->getHomeLoan24b()
        );

        $rows = [];
        foreach ($res['schedule'] as $row) {
            $rows[] = [
                $row['label'],
                $row['gross_income'],
                $row['old_tax'],
                $row['new_tax'],
                $row['savings'],
            ];
        }

        return [
            'headers'  => [
                'Salary Tier',
                "Gross Income ({$symbol})",
                "Old Regime Tax ({$symbol})",
                "New Regime Tax ({$symbol})",
                "Regime Savings ({$symbol})",
            ],
            'rows'     => $rows,
            'filename' => $filename,
        ];
    }

    /**
     * @param array<string, mixed> $post
     * @return array<string, mixed>
     */
    private function buildEpfPdf(array $post, string $symbol): array
    {
        $inputs = $this->parseEpfInputs($post);
        $res = EpfEngine::calculate(
            $inputs->getBasicSalary(),
            $inputs->getCurrentAge(),
            $inputs->getRetirementAge(),
            $inputs->getVpfPercent(),
            $inputs->getSalaryHike(),
            $inputs->getInterestRate(),
            $inputs->getCurrentBalance(),
            $inputs->isCapEps()
        );

        $headers = ['Year', 'Age', 'Opening Balance', 'Employee + VPF', 'Employer EPF', 'Interest', 'Closing Balance'];
        $rows = array_map(fn($r) => [
            'Year ' . $r['year'],
            (string) $r['age'],
            $this->formatMoney($r['opening_balance'], $symbol),
            $this->formatMoney($r['employee_contribution'], $symbol),
            $this->formatMoney($r['employer_contribution'], $symbol),
            $this->formatMoney($r['interest_earned'], $symbol),
            $this->formatMoney($r['closing_balance'], $symbol),
        ], $res['schedule']);

        return [
            'years'                 => $res['tenure_years'],
            'has_swp'               => true,
            'doc_title'             => 'EPF & VPF Provident Fund Schedule',
            'doc_subtitle'          => 'EPFO Monthly Running-Balance Compounding & EPS Split Audit',
            'proposal_prefix'       => 'EPF-',
            'summary_invested'      => $this->formatMoney($res['total_employee_contribution'], $symbol),
            'summary_interest'      => $this->formatMoney($res['total_employer_contribution'], $symbol),
            'summary_withdrawn'     => $this->formatMoney($res['total_interest'], $symbol),
            'summary_corpus'        => $this->formatMoney($res['maturity_corpus'], $symbol),
            'raw_invested'          => $res['total_invested'],
            'raw_corpus'            => $res['maturity_corpus'],
            'raw_withdrawn'         => 0.0,
            'multiplier_override'   => $res['total_invested'] > 0
                ? number_format($res['maturity_corpus'] / $res['total_invested'], 2) . 'x'
                : '1.00x',
            'kpi_labels'            => [
                'invested'   => 'Employee + VPF',
                'returns'    => 'Employer EPF Match',
                'withdrawn'  => 'EPFO Interest',
                'corpus'     => 'EPF Maturity Corpus',
                'multiplier' => 'Corpus Multiplier',
            ],
            'config_badge'          => 'EPFO & VPF Contribution Parameters',
            'config_rows'           => [
                ['l1' => 'Monthly Basic + DA:', 'v1' => $this->formatMoney($res['basic_salary'], $symbol), 'l2' => 'Voluntary VPF / Hike:', 'v2' => "{$res['vpf_percent']}% / {$res['salary_hike']}% p.a."],
                ['l1' => 'EPFO Interest Rate:', 'v1' => $res['interest_rate'] . '% p.a.', 'l2' => 'EPS Wage Cap (₹15,000):', 'v2' => $res['cap_eps'] ? 'Capped (₹1,250/mo EPS)' : 'Uncapped 8.33% EPS'],
                ['l1' => 'Total Diverted to EPS:', 'v1' => $this->formatMoney($res['total_eps_diverted'], $symbol), 'l2' => '₹2.50 Lakh Tax-Free Check:', 'v2' => $res['exceeds_250k_cap'] ? 'Exceeds ₹2.50 Lakh Limit' : 'Within Tax-Free Cap'],
            ],
            'has_inflation_callout' => false,
            'table_html'            => $this->buildHtmlTable($headers, $rows, [
                'TOTAL / END',
                (string) $res['retirement_age'],
                $this->formatMoney($res['total_invested'], $symbol),
                $this->formatMoney($res['total_employee_contribution'], $symbol),
                $this->formatMoney($res['total_employer_contribution'], $symbol),
                $this->formatMoney($res['total_interest'], $symbol),
                $this->formatMoney($res['maturity_corpus'], $symbol),
            ]),
        ];
    }

    /**
     * @param array<string, mixed> $post
     * @return array<string, mixed>
     */
    private function buildTaxHarvestPdf(array $post, string $symbol): array
    {
        $inputs = $this->parseTaxHarvestInputs($post);
        $res = TaxHarvestEngine::calculate(
            $inputs->getPortfolioValue(),
            $inputs->getInvestedCost(),
            $inputs->getExpectedReturn(),
            $inputs->getHoldingYears(),
            $inputs->getGrandfatherFmv(),
            $inputs->isIncludeCess()
        );

        $headers = ['Year', 'Gross Corpus', 'Buy & Hold Tax', 'Harvested', 'Tax Saved', 'Net Wealth'];
        $rows = array_map(fn($r) => [
            'Year ' . $r['year'],
            $this->formatMoney($r['gross_value'], $symbol),
            $this->formatMoney($r['buy_hold_tax'], $symbol),
            $this->formatMoney($r['harvested_this_year'], $symbol),
            $this->formatMoney($r['tax_saved'], $symbol),
            $this->formatMoney($r['net_harvested_wealth'], $symbol),
        ], $res['schedule']);
        $totalHarvested = (float) array_sum(array_map(static fn(array $r): float => (float) $r['harvested_this_year'], $res['schedule']));
        $lastGross = !empty($res['schedule']) ? (float) $res['schedule'][count($res['schedule']) - 1]['gross_value'] : (float) $res['net_post_tax_wealth'];

        return [
            'years'                 => $inputs->getHoldingYears(),
            'has_swp'               => true,
            'doc_title'             => 'Section 198 LTCG Tax Harvesting Report',
            'doc_subtitle'          => 'Annual ₹1,25,000 Cost-Basis Step-Up & Tax Savings Analysis',
            'proposal_prefix'       => 'LTCG-',
            'summary_invested'      => $this->formatMoney($res['buy_hold_tax'], $symbol),
            'summary_interest'      => $this->formatMoney($res['harvested_tax'], $symbol),
            'summary_withdrawn'     => $this->formatMoney($res['cumulative_tax_saved'], $symbol),
            'summary_corpus'        => $this->formatMoney($res['net_post_tax_wealth'], $symbol),
            'raw_invested'          => $res['effective_cost_basis'],
            'raw_corpus'            => $res['net_post_tax_wealth'],
            'raw_withdrawn'         => 0.0,
            'multiplier_override'   => sprintf('%.1f%% LTCG', $res['effective_tax_rate_pct']),
            'kpi_labels'            => [
                'invested'   => 'Buy & Hold Tax',
                'returns'    => 'Harvested LTCG Tax',
                'withdrawn'  => 'Cumulative Tax Saved',
                'corpus'     => 'Net Post-Tax Wealth',
                'multiplier' => 'Effective Tax Rate',
            ],
            'config_badge'          => 'Capital Gains & Section 198 Parameters',
            'config_rows'           => [
                ['l1' => 'Portfolio Value:', 'v1' => $this->formatMoney($res['portfolio_value'], $symbol), 'l2' => 'Effective Cost Basis:', 'v2' => $this->formatMoney($res['effective_cost_basis'], $symbol)],
                ['l1' => 'Expected Return:', 'v1' => "{$res['expected_return']}% CAGR ({$res['holding_years']} Yrs)", 'l2' => 'Mar 31 + Apr 1 Split:', 'v2' => $this->formatMoney($res['march_april_savings'], $symbol)],
            ],
            'has_inflation_callout' => false,
            'table_html'            => $this->buildHtmlTable($headers, $rows, [
                'TOTAL / END',
                $this->formatMoney($lastGross, $symbol),
                $this->formatMoney($res['buy_hold_tax'], $symbol),
                $this->formatMoney($totalHarvested, $symbol),
                $this->formatMoney($res['cumulative_tax_saved'], $symbol),
                $this->formatMoney($res['net_post_tax_wealth'], $symbol),
            ]),
        ];
    }

    /**
     * @param array<string, mixed> $post
     * @return array<string, mixed>
     */
    private function buildIncomeTaxPdf(array $post, string $symbol): array
    {
        $inputs = $this->parseIncomeTaxInputs($post);
        $res = IncomeTaxEngine::calculate(
            $inputs->getGrossSalary(),
            $inputs->getBasicSalary(),
            $inputs->getHraReceived(),
            $inputs->getRentPaid(),
            $inputs->isMetro(),
            $inputs->getSec80c(),
            $inputs->getSec80d(),
            $inputs->getNps80ccd1b(),
            $inputs->getHomeLoan24b()
        );

        $headers = ['Salary Tier', 'Gross Income', 'Old Regime Tax', 'New Regime Tax', 'Regime Savings'];
        $rows = array_map(fn($r) => [
            $r['label'],
            $this->formatMoney($r['gross_income'], $symbol),
            $this->formatMoney($r['old_tax'], $symbol),
            $this->formatMoney($r['new_tax'], $symbol),
            $this->formatMoney($r['savings'], $symbol),
        ], $res['schedule']);

        return [
            'years'                 => max(1, count($res['schedule'])),
            'has_swp'               => true,
            'doc_title'             => 'FY 2025-26 Income Tax & HRA Comparison Report',
            'doc_subtitle'          => 'Old Tax Regime (Chapter VI-A + HRA) vs. New Regime (₹12L 87A Rebate)',
            'proposal_prefix'       => 'ITR-',
            'summary_invested'      => $this->formatMoney($res['hra_exemption'], $symbol),
            'summary_interest'      => $this->formatMoney($res['old_total_tax'], $symbol),
            'summary_withdrawn'     => $this->formatMoney($res['new_total_tax'], $symbol),
            'summary_corpus'        => $this->formatMoney($res['tax_savings'], $symbol),
            'raw_invested'          => $res['gross_salary'],
            'raw_corpus'            => max(0.0, $res['gross_salary'] - min($res['old_total_tax'], $res['new_total_tax'])),
            'raw_withdrawn'         => 0.0,
            'multiplier_override'   => strtoupper($res['recommended_regime']) . ' REGIME',
            'kpi_labels'            => [
                'invested'   => 'HRA Exemption',
                'returns'    => 'Old Regime Tax',
                'withdrawn'  => 'New Regime Tax',
                'corpus'     => 'Recommended Savings',
                'multiplier' => 'Optimal Choice',
            ],
            'config_badge'          => 'Salary Structure & Deduction Parameters',
            'config_rows'           => [
                ['l1' => 'Annual Gross Salary:', 'v1' => $this->formatMoney($res['gross_salary'], $symbol), 'l2' => 'Annual Basic + DA:', 'v2' => $this->formatMoney($res['basic_salary'], $symbol) . ($res['is_metro'] ? ' (Metro)' : ' (Non-Metro)')],
                ['l1' => 'Old Regime Deductions:', 'v1' => $this->formatMoney($res['old_total_deductions'], $symbol), 'l2' => 'Effective Tax (O / N):', 'v2' => "{$res['old_effective_rate']}% / {$res['new_effective_rate']}%"],
            ],
            'has_inflation_callout' => false,
            'table_html'            => $this->buildHtmlTable($headers, $rows),
        ];
    }

    /**
     * @param array<string, mixed> $post
     */
    private function parseEpfInputs(array $post): EpfInputs
    {
        return new EpfInputs(
            $this->readFloat($post, 'epf_basic_salary', EpfEngine::DEFAULT_BASIC_SALARY),
            $this->readInt($post, 'epf_current_age', EpfEngine::DEFAULT_CURRENT_AGE),
            $this->readInt($post, 'epf_retirement_age', EpfEngine::DEFAULT_RETIREMENT_AGE),
            $this->readFloat($post, 'epf_vpf_percent', EpfEngine::DEFAULT_VPF_PERCENT),
            $this->readFloat($post, 'epf_salary_hike', EpfEngine::DEFAULT_SALARY_HIKE),
            $this->readFloat($post, 'epf_interest_rate', EpfEngine::DEFAULT_INTEREST_RATE),
            $this->readFloat($post, 'epf_current_balance', EpfEngine::DEFAULT_CURRENT_BALANCE),
            $this->readBool($post, 'epf_cap_eps', EpfEngine::DEFAULT_CAP_EPS)
        );
    }

    /**
     * @param array<string, mixed> $post
     */
    private function parseTaxHarvestInputs(array $post): TaxHarvestInputs
    {
        return new TaxHarvestInputs(
            $this->readFloat($post, 'tax_portfolio_value', TaxHarvestEngine::DEFAULT_PORTFOLIO_VALUE),
            $this->readFloat($post, 'tax_invested_cost', TaxHarvestEngine::DEFAULT_INVESTED_COST),
            $this->readFloat($post, 'tax_expected_return', TaxHarvestEngine::DEFAULT_EXPECTED_RETURN),
            $this->readInt($post, 'tax_holding_years', TaxHarvestEngine::DEFAULT_HOLDING_YEARS),
            $this->readFloat($post, 'tax_grandfather_fmv', TaxHarvestEngine::DEFAULT_GRANDFATHER_FMV),
            $this->readBool($post, 'tax_include_cess', TaxHarvestEngine::DEFAULT_INCLUDE_CESS)
        );
    }

    /**
     * @param array<string, mixed> $post
     */
    private function parseIncomeTaxInputs(array $post): IncomeTaxInputs
    {
        return new IncomeTaxInputs(
            $this->readFloat($post, 'it_gross_salary', IncomeTaxEngine::DEFAULT_GROSS_SALARY),
            $this->readFloat($post, 'it_basic_salary', IncomeTaxEngine::DEFAULT_BASIC_SALARY),
            $this->readFloat($post, 'it_hra_received', IncomeTaxEngine::DEFAULT_HRA_RECEIVED),
            $this->readFloat($post, 'it_rent_paid', IncomeTaxEngine::DEFAULT_RENT_PAID),
            $this->readBool($post, 'it_is_metro', IncomeTaxEngine::DEFAULT_IS_METRO),
            $this->readFloat($post, 'it_sec_80c', IncomeTaxEngine::DEFAULT_SEC_80C),
            $this->readFloat($post, 'it_sec_80d', IncomeTaxEngine::DEFAULT_SEC_80D),
            $this->readFloat($post, 'it_nps_80ccd1b', IncomeTaxEngine::DEFAULT_NPS_80CCD1B),
            $this->readFloat($post, 'it_home_loan_24b', IncomeTaxEngine::DEFAULT_HOME_LOAN_24B)
        );
    }
}
