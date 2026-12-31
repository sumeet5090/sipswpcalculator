<?php

declare(strict_types=1);

namespace Services\Hydration;

use Core\CurrencyHelper;
use Core\Inputs\CalculatorInputsInterface;
use Core\Inputs\EpfInputs;
use Core\Inputs\GratuityInputs;
use Core\Inputs\IncomeTaxInputs;
use Core\Inputs\NpsInputs;
use Core\Inputs\PostRetirementInputs;
use Core\Inputs\TaxHarvestInputs;
use Core\Math\EpfEngine;
use Core\Math\GratuityEngine;
use Core\Math\IncomeTaxEngine;
use Core\Math\NpsEngine;
use Core\Math\PostRetirementEngine;
use Core\Math\TaxHarvestEngine;

/**
 * SSR hydration builder for Gratuity, NPS, Post-Retirement, EPF/VPF, Tax Harvesting, and Income Tax calculators.
 */
final class RetirementAndTaxHydrator
{
    /** @var callable(list<array<string, mixed>>): list<array<string, mixed>> */
    private $milestoneExtractor;

    /**
     * @param callable(list<array<string, mixed>>): list<array<string, mixed>> $milestoneExtractor
     */
    public function __construct(callable $milestoneExtractor)
    {
        $this->milestoneExtractor = $milestoneExtractor;
    }

    /**
     * @return array{initial_kpis: array<string, mixed>, initial_schedule: list<array<string, mixed>>, initial_telemetry: array<string, mixed>}|null
     */
    public function hydrate(CalculatorInputsInterface $inputs): ?array
    {
        return match (true) {
            $inputs instanceof GratuityInputs       => $this->hydrateGratuity($inputs),
            $inputs instanceof NpsInputs            => $this->hydrateNps($inputs),
            $inputs instanceof PostRetirementInputs => $this->hydratePostRetirement($inputs),
            $inputs instanceof EpfInputs            => $this->hydrateEpf($inputs),
            $inputs instanceof TaxHarvestInputs     => $this->hydrateTaxHarvest($inputs),
            $inputs instanceof IncomeTaxInputs      => $this->hydrateIncomeTax($inputs),
            default => null,
        };
    }

    /**
     * @return array{initial_kpis: array<string, mixed>, initial_schedule: list<array<string, mixed>>, initial_telemetry: array<string, mixed>}
     */
    private function hydrateGratuity(GratuityInputs $inputs): array
    {
        $res = GratuityEngine::calculate(
            $inputs->getMonthlySalary(),
            $inputs->getTenureYears(),
            $inputs->getTenureMonths(),
            $inputs->isCoveredByAct()
        );

        $rows = [];
        foreach ($res['schedule'] as $item) {
            $rows[] = [
                'year'                   => (int) $item['year'],
                'cumulative_invested'    => (float) $res['monthly_salary'],
                'interest'               => (float) $item['accrued_amount'],
                'combined_total'         => (float) $item['accrued_amount'],
                'cumulative_withdrawals' => 0.0,
            ];
        }

        return [
            'initial_kpis' => [
                'is_dual_mode'      => false,
                'invested_compact'  => CurrencyHelper::formatCompactInr($res['monthly_salary']),
                'invested_exact'    => CurrencyHelper::formatInr($res['monthly_salary']),
                'maturity_compact'  => CurrencyHelper::formatCompactInr($res['tax_exempt_amount']),
                'maturity_exact'    => CurrencyHelper::formatInr($res['tax_exempt_amount']),
                'gain_badge_text'   => $res['is_eligible'] ? '✓ Statutory Vested' : '⚠️ Not Vested (<5 Yrs)',
                'withdrawn_compact' => CurrencyHelper::formatCompactInr($res['taxable_amount']),
                'withdrawn_exact'   => CurrencyHelper::formatInr($res['taxable_amount']),
                'corpus_compact'    => CurrencyHelper::formatCompactInr($res['gratuity_amount']),
                'corpus_exact'      => CurrencyHelper::formatInr($res['gratuity_amount']),
            ],
            'initial_schedule'  => ($this->milestoneExtractor)($rows),
            'initial_telemetry' => [],
        ];
    }

    /**
     * @return array{initial_kpis: array<string, mixed>, initial_schedule: list<array<string, mixed>>, initial_telemetry: array<string, mixed>}
     */
    private function hydrateNps(NpsInputs $inputs): array
    {
        $res = NpsEngine::calculate(
            $inputs->getMonthlyContribution(),
            $inputs->getCurrentAge(),
            $inputs->getRetirementAge(),
            $inputs->getExpectedReturnRate(),
            $inputs->getAnnuityPercent(),
            $inputs->getAnnuityReturnRate()
        );

        $rows = [];
        foreach ($res['schedule'] as $item) {
            $rows[] = [
                'year'                   => (int) $item['year'],
                'cumulative_invested'    => (float) $item['invested'],
                'interest'               => (float) $item['interest'],
                'combined_total'         => (float) $item['balance'],
                'cumulative_withdrawals' => 0.0,
            ];
        }

        return [
            'initial_kpis' => [
                'is_dual_mode'      => false,
                'invested_compact'  => CurrencyHelper::formatCompactInr($res['total_invested']),
                'invested_exact'    => CurrencyHelper::formatInr($res['total_invested']),
                'maturity_compact'  => CurrencyHelper::formatCompactInr($res['total_interest']),
                'maturity_exact'    => CurrencyHelper::formatInr($res['total_interest']),
                'gain_badge_text'   => $res['is_small_corpus_eligible']
                    ? '100% Lump Sum Eligible (≤₹5L)'
                    : '✓ 60% Tax-Free Lump Sum',
                'withdrawn_compact' => CurrencyHelper::formatCompactInr($res['lump_sum_amount']),
                'withdrawn_exact'   => CurrencyHelper::formatInr($res['lump_sum_amount']),
                'corpus_compact'    => CurrencyHelper::formatCompactInr($res['monthly_pension']),
                'corpus_exact'      => CurrencyHelper::formatInr($res['monthly_pension']),
            ],
            'initial_schedule'  => ($this->milestoneExtractor)($rows),
            'initial_telemetry' => [],
        ];
    }

    /**
     * @return array{initial_kpis: array<string, mixed>, initial_schedule: list<array<string, mixed>>, initial_telemetry: array<string, mixed>}
     */
    private function hydratePostRetirement(PostRetirementInputs $inputs): array
    {
        $pension = $inputs->getGuaranteedPension();
        $res = PostRetirementEngine::calculate(
            $inputs->getExistingCorpus(),
            $inputs->getGratuityLumpSum(),
            $inputs->getNpsLumpSum(),
            $pension,
            $inputs->getMonthlyExpense(),
            $inputs->getExpectedReturn(),
            $inputs->getInflationRate(),
            $inputs->getCurrentAge(),
            $inputs->getPlanningHorizonYears()
        );

        $rows = [];
        $cumSwp = 0.0;
        foreach ($res['schedule'] as $item) {
            $cumSwp += (float) $item['annual_swp_drawn'];
            $rows[] = [
                'year'                   => (int) $item['year'],
                'cumulative_invested'    => (float) $res['total_initial_corpus'],
                'interest'               => (float) $item['growth_earned'],
                'combined_total'         => (float) $item['closing_balance'],
                'cumulative_withdrawals' => round($cumSwp),
            ];
        }

        $depletionAge = $res['depletion_age'] ?? 0;
        $depletionYear = $res['depletion_year'] ?? 0;

        return [
            'initial_kpis' => [
                'is_dual_mode'      => false,
                'invested_compact'  => CurrencyHelper::formatCompactInr($res['total_initial_corpus']),
                'invested_exact'    => CurrencyHelper::formatInr($res['total_initial_corpus']),
                'maturity_compact'  => CurrencyHelper::formatCompactInr($pension),
                'maturity_exact'    => CurrencyHelper::formatInr($pension),
                'gain_badge_text'   => $res['is_perpetual']
                    ? '✓ 100% Fully Funded (Age 90+)'
                    : "⚠️ Depleted at Age {$depletionAge} (Yr {$depletionYear})",
                'withdrawn_compact' => CurrencyHelper::formatCompactInr($res['initial_monthly_swp']),
                'withdrawn_exact'   => CurrencyHelper::formatInr($res['initial_monthly_swp']),
                'corpus_compact'    => $res['is_perpetual'] ? 'Age 90+' : "Age {$depletionAge}",
                'corpus_exact'      => $res['is_perpetual'] ? 'Perpetual Lifespan' : "Depleted in Year {$depletionYear}",
            ],
            'initial_schedule'  => ($this->milestoneExtractor)($rows),
            'initial_telemetry' => [],
        ];
    }

    /**
     * @return array{initial_kpis: array<string, mixed>, initial_schedule: list<array<string, mixed>>, initial_telemetry: array<string, mixed>}
     */
    private function hydrateEpf(EpfInputs $inputs): array
    {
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

        $cumInvested = $inputs->getCurrentBalance();
        $rows = [];
        foreach ($res['schedule'] as $item) {
            $cumInvested += (float) $item['employee_contribution'] + (float) $item['employer_contribution'];
            $rows[] = [
                'year'                   => (int) $item['year'],
                'cumulative_invested'    => $cumInvested,
                'interest'               => (float) $item['interest_earned'],
                'combined_total'         => (float) $item['closing_balance'],
                'cumulative_withdrawals' => 0.0,
            ];
        }

        return [
            'initial_kpis' => [
                'is_dual_mode'      => false,
                'invested_compact'  => CurrencyHelper::formatCompactInr($res['total_employee_contribution']),
                'invested_exact'    => CurrencyHelper::formatInr($res['total_employee_contribution']),
                'maturity_compact'  => CurrencyHelper::formatCompactInr($res['total_employer_contribution']),
                'maturity_exact'    => CurrencyHelper::formatInr($res['total_employer_contribution']),
                'gain_badge_text'   => $res['exceeds_250k_cap']
                    ? '⚠️ Exceeds ₹2.5L Tax-Free Cap'
                    : '✓ 100% Tax-Free (EEE)',
                'withdrawn_compact' => CurrencyHelper::formatCompactInr($res['total_interest']),
                'withdrawn_exact'   => CurrencyHelper::formatInr($res['total_interest']),
                'corpus_compact'    => CurrencyHelper::formatCompactInr($res['maturity_corpus']),
                'corpus_exact'      => CurrencyHelper::formatInr($res['maturity_corpus']),
            ],
            'initial_schedule'  => ($this->milestoneExtractor)($rows),
            'initial_telemetry' => [],
        ];
    }

    /**
     * @return array{initial_kpis: array<string, mixed>, initial_schedule: list<array<string, mixed>>, initial_telemetry: array<string, mixed>}
     */
    private function hydrateTaxHarvest(TaxHarvestInputs $inputs): array
    {
        $res = TaxHarvestEngine::calculate(
            $inputs->getPortfolioValue(),
            $inputs->getInvestedCost(),
            $inputs->getExpectedReturn(),
            $inputs->getHoldingYears(),
            $inputs->getGrandfatherFmv(),
            $inputs->isIncludeCess()
        );

        $rows = [];
        foreach ($res['schedule'] as $item) {
            $rows[] = [
                'year'                   => (int) $item['year'],
                'cumulative_invested'    => (float) $res['effective_cost_basis'],
                'interest'               => (float) $item['tax_saved'],
                'combined_total'         => (float) $item['net_harvested_wealth'],
                'cumulative_withdrawals' => 0.0,
            ];
        }

        return [
            'initial_kpis' => [
                'is_dual_mode'      => false,
                'invested_compact'  => CurrencyHelper::formatCompactInr($res['buy_hold_tax']),
                'invested_exact'    => CurrencyHelper::formatInr($res['buy_hold_tax']),
                'maturity_compact'  => CurrencyHelper::formatCompactInr($res['harvested_tax']),
                'maturity_exact'    => CurrencyHelper::formatInr($res['harvested_tax']),
                'gain_badge_text'   => "{$res['effective_tax_rate_pct']}% Effective LTCG",
                'withdrawn_compact' => CurrencyHelper::formatCompactInr($res['cumulative_tax_saved']),
                'withdrawn_exact'   => CurrencyHelper::formatInr($res['cumulative_tax_saved']),
                'corpus_compact'    => CurrencyHelper::formatCompactInr($res['net_post_tax_wealth']),
                'corpus_exact'      => CurrencyHelper::formatInr($res['net_post_tax_wealth']),
            ],
            'initial_schedule'  => ($this->milestoneExtractor)($rows),
            'initial_telemetry' => [],
        ];
    }

    /**
     * @return array{initial_kpis: array<string, mixed>, initial_schedule: list<array<string, mixed>>, initial_telemetry: array<string, mixed>}
     */
    private function hydrateIncomeTax(IncomeTaxInputs $inputs): array
    {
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
        foreach ($res['schedule'] as $item) {
            $rows[] = [
                'year'                   => (int) $item['bracket_index'],
                'cumulative_invested'    => (float) $item['old_tax'],
                'interest'               => (float) $item['savings'],
                'combined_total'         => (float) $item['new_tax'],
                'cumulative_withdrawals' => 0.0,
            ];
        }

        return [
            'initial_kpis' => [
                'is_dual_mode'      => false,
                'invested_compact'  => CurrencyHelper::formatCompactInr($res['hra_exemption']),
                'invested_exact'    => CurrencyHelper::formatInr($res['hra_exemption']),
                'maturity_compact'  => CurrencyHelper::formatCompactInr($res['old_total_tax']),
                'maturity_exact'    => CurrencyHelper::formatInr($res['old_total_tax']),
                'gain_badge_text'   => $res['recommended_regime'] === 'new' ? 'Winner: New Regime' : 'Winner: Old Regime',
                'withdrawn_compact' => CurrencyHelper::formatCompactInr($res['new_total_tax']),
                'withdrawn_exact'   => CurrencyHelper::formatInr($res['new_total_tax']),
                'corpus_compact'    => CurrencyHelper::formatCompactInr($res['tax_savings']),
                'corpus_exact'      => CurrencyHelper::formatInr($res['tax_savings']),
            ],
            'initial_schedule'  => ($this->milestoneExtractor)($rows),
            'initial_telemetry' => [],
        ];
    }
}
