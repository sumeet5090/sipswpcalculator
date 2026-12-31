<?php

declare(strict_types=1);

namespace Services\Hydration;

use Core\CurrencyHelper;
use Core\Inputs\CagrInputs;
use Core\Inputs\CalculatorInputsInterface;
use Core\Inputs\CompoundInterestInputs;
use Core\Inputs\EmiInputs;
use Core\Inputs\FdInputs;
use Core\Inputs\InflationInputs;
use Core\Inputs\PpfInputs;
use Core\Math\CagrEngine;
use Core\Math\CompoundInterestEngine;
use Core\Math\EmiEngine;
use Core\Math\FdEngine;
use Core\Math\InflationEngine;
use Core\Math\PpfEngine;

/**
 * SSR hydration builder for Compound Interest, CAGR, EMI, Inflation, PPF, and FD calculators.
 */
final class SavingsAndLoanHydrator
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
            $inputs instanceof CompoundInterestInputs => $this->hydrateCompoundInterest($inputs),
            $inputs instanceof CagrInputs             => $this->hydrateCagr($inputs),
            $inputs instanceof EmiInputs              => $this->hydrateEmi($inputs),
            $inputs instanceof InflationInputs        => $this->hydrateInflation($inputs),
            $inputs instanceof PpfInputs              => $this->hydratePpf($inputs),
            $inputs instanceof FdInputs               => $this->hydrateFd($inputs),
            default => null,
        };
    }

    /**
     * @return array{initial_kpis: array<string, mixed>, initial_schedule: list<array<string, mixed>>, initial_telemetry: array<string, mixed>}
     */
    private function hydrateCompoundInterest(CompoundInterestInputs $inputs): array
    {
        $res = (new CompoundInterestEngine())->calculate(
            $inputs->getPrincipal(),
            $inputs->getRate(),
            $inputs->getYears(),
            $inputs->getFrequency()
        );
        $principal = (float) $res['principal'];
        $interest = (float) $res['total_interest'];
        $finalAmount = (float) $res['final_amount'];
        $gainPct = $principal > 0 ? (int) round(($interest / $principal) * 100) : 0;

        $rows = [];
        foreach ($res['schedule'] as $item) {
            $rows[] = [
                'year'                   => (int) $item['year'],
                'cumulative_invested'    => $principal,
                'interest'               => (float) $item['interest_earned'],
                'combined_total'         => (float) $item['closing_balance'],
                'cumulative_withdrawals' => 0.0,
            ];
        }

        return [
            'initial_kpis' => [
                'is_dual_mode'     => false,
                'invested_compact' => CurrencyHelper::formatCompactInr($principal),
                'invested_exact'   => CurrencyHelper::formatInr($principal),
                'maturity_compact' => CurrencyHelper::formatCompactInr($interest),
                'maturity_exact'   => CurrencyHelper::formatInr($interest),
                'gain_badge_text'  => "+{$gainPct}% (EAR: {$res['effective_annual_rate']}%)",
                'corpus_compact'   => CurrencyHelper::formatCompactInr($finalAmount),
                'corpus_exact'     => CurrencyHelper::formatInr($finalAmount),
            ],
            'initial_schedule'  => ($this->milestoneExtractor)($rows),
            'initial_telemetry' => [],
        ];
    }

    /**
     * @return array{initial_kpis: array<string, mixed>, initial_schedule: list<array<string, mixed>>, initial_telemetry: array<string, mixed>}
     */
    private function hydrateCagr(CagrInputs $inputs): array
    {
        $initial = $inputs->getInitialValue();
        $final = $inputs->getFinalValue();
        $years = $inputs->getYears();
        $res = (new CagrEngine())->calculate($initial, $final, $years);

        $fullYears = max(1, (int) ceil($years));
        $annualRate = $res['cagr_percentage'] / 100.0;
        $prevVal = $initial;
        $rows = [];
        for ($yr = 1; $yr <= $fullYears; $yr++) {
            $tFrac = min((float) $yr, $years);
            $currentVal = round($initial * pow(1.0 + $annualRate, $tFrac));
            $rows[] = [
                'year'                   => $yr,
                'cumulative_invested'    => $initial,
                'interest'               => $currentVal - $prevVal,
                'combined_total'         => $currentVal,
                'cumulative_withdrawals' => 0.0,
            ];
            $prevVal = $currentVal;
        }

        $pct = (float) $res['absolute_return_percentage'];
        $sign = $pct >= 0 ? '+' : '';
        $cagrFormatted = sprintf('%.2f%% p.a.', $res['cagr_percentage']);

        return [
            'initial_kpis' => [
                'is_dual_mode'     => false,
                'invested_compact' => CurrencyHelper::formatCompactInr($initial),
                'invested_exact'   => CurrencyHelper::formatInr($initial),
                'maturity_compact' => CurrencyHelper::formatCompactInr($res['total_gain']),
                'maturity_exact'   => CurrencyHelper::formatInr($res['total_gain']),
                'gain_badge_text'  => sprintf('%s%.1f%% (%.2fx)', $sign, $pct, $res['multiplier']),
                'corpus_compact'   => $cagrFormatted,
                'corpus_exact'     => $cagrFormatted,
            ],
            'initial_schedule'  => ($this->milestoneExtractor)($rows),
            'initial_telemetry' => [],
        ];
    }

    /**
     * @return array{initial_kpis: array<string, mixed>, initial_schedule: list<array<string, mixed>>, initial_telemetry: array<string, mixed>}
     */
    private function hydrateEmi(EmiInputs $inputs): array
    {
        $res = (new EmiEngine())->calculate($inputs->getPrincipal(), $inputs->getRate(), $inputs->getYears());
        $principal = (float) $res['principal'];
        $interest = (float) $res['total_interest'];
        $totalPayment = $principal + $interest;
        $emiRounded = round((float) $res['monthly_emi']);

        $cumulativePrincipalPaid = 0.0;
        $rows = [];
        foreach ($res['schedule'] as $item) {
            $cumulativePrincipalPaid += (float) $item['principal_paid'];
            $rows[] = [
                'year'                   => (int) $item['year'],
                'cumulative_invested'    => round($cumulativePrincipalPaid),
                'interest'               => (float) $item['interest_paid'],
                'combined_total'         => (float) $item['closing_balance'],
                'cumulative_withdrawals' => 0.0,
            ];
        }

        return [
            'initial_kpis' => [
                'is_dual_mode'      => false,
                'invested_compact'  => CurrencyHelper::formatCompactInr($principal),
                'invested_exact'    => CurrencyHelper::formatInr($principal),
                'maturity_compact'  => CurrencyHelper::formatCompactInr($interest),
                'maturity_exact'    => CurrencyHelper::formatInr($interest),
                'gain_badge_text'   => sprintf('%.1f%% of Loan', $res['interest_ratio_percentage']),
                'withdrawn_compact' => CurrencyHelper::formatCompactInr($totalPayment),
                'withdrawn_exact'   => CurrencyHelper::formatInr($totalPayment),
                'corpus_compact'    => CurrencyHelper::formatCompactInr($emiRounded) . ' / mo',
                'corpus_exact'      => CurrencyHelper::formatInr($emiRounded) . ' / mo',
            ],
            'initial_schedule'  => ($this->milestoneExtractor)($rows),
            'initial_telemetry' => [],
        ];
    }

    /**
     * @return array{initial_kpis: array<string, mixed>, initial_schedule: list<array<string, mixed>>, initial_telemetry: array<string, mixed>}
     */
    private function hydrateInflation(InflationInputs $inputs): array
    {
        $pv = $inputs->getAmount();
        $res = (new InflationEngine())->calculate($pv, $inputs->getRate(), $inputs->getYears());

        $prevCost = $pv;
        $rows = [];
        foreach ($res['schedule'] as $item) {
            $step = (float) $item['future_cost'] - $prevCost;
            $prevCost = (float) $item['future_cost'];
            $rows[] = [
                'year'                   => (int) $item['year'],
                'cumulative_invested'    => $pv,
                'interest'               => $step,
                'combined_total'         => (float) $item['future_cost'],
                'cumulative_withdrawals' => 0.0,
            ];
        }

        return [
            'initial_kpis' => [
                'is_dual_mode'     => false,
                'invested_compact' => CurrencyHelper::formatCompactInr($pv),
                'invested_exact'   => CurrencyHelper::formatInr($pv),
                'maturity_compact' => CurrencyHelper::formatCompactInr($res['cost_increase']),
                'maturity_exact'   => CurrencyHelper::formatInr($res['cost_increase']),
                'gain_badge_text'  => sprintf('-%.1f%% Value', $res['purchasing_power_loss_percentage']),
                'corpus_compact'   => CurrencyHelper::formatCompactInr($res['future_cost']),
                'corpus_exact'     => CurrencyHelper::formatInr($res['future_cost']),
            ],
            'initial_schedule'  => ($this->milestoneExtractor)($rows),
            'initial_telemetry' => [],
        ];
    }

    /**
     * @return array{initial_kpis: array<string, mixed>, initial_schedule: list<array<string, mixed>>, initial_telemetry: array<string, mixed>}
     */
    private function hydratePpf(PpfInputs $inputs): array
    {
        $res = PpfEngine::calculate(
            $inputs->getAnnualInvestment(),
            $inputs->getRate(),
            $inputs->getYears(),
            $inputs->getTiming()
        );

        $cumDeposit = 0.0;
        $rows = [];
        foreach ($res['schedule'] as $item) {
            $cumDeposit += (float) $item['annual_deposit'];
            $rows[] = [
                'year'                   => (int) $item['year'],
                'cumulative_invested'    => $cumDeposit,
                'interest'               => (float) $item['interest_earned'],
                'combined_total'         => (float) $item['closing_balance'],
                'cumulative_withdrawals' => 0.0,
            ];
        }

        return [
            'initial_kpis' => [
                'is_dual_mode'     => false,
                'invested_compact' => CurrencyHelper::formatCompactInr($res['total_invested']),
                'invested_exact'   => CurrencyHelper::formatInr($res['total_invested']),
                'maturity_compact' => CurrencyHelper::formatCompactInr($res['total_interest']),
                'maturity_exact'   => CurrencyHelper::formatInr($res['total_interest']),
                'gain_badge_text'  => '100% Tax-Free (EEE)',
                'corpus_compact'   => CurrencyHelper::formatCompactInr($res['maturity_amount']),
                'corpus_exact'     => CurrencyHelper::formatInr($res['maturity_amount']),
            ],
            'initial_schedule'  => ($this->milestoneExtractor)($rows),
            'initial_telemetry' => [],
        ];
    }

    /**
     * @return array{initial_kpis: array<string, mixed>, initial_schedule: list<array<string, mixed>>, initial_telemetry: array<string, mixed>}
     */
    private function hydrateFd(FdInputs $inputs): array
    {
        $res = FdEngine::calculate(
            $inputs->getAmount(),
            $inputs->getRate(),
            $inputs->getYears(),
            $inputs->isSenior(),
            $inputs->getPayoutFrequency()
        );

        $cumPayout = 0.0;
        $rows = [];
        foreach ($res['yearly_schedule'] as $item) {
            $cumPayout += (float) $item['payout_withdrawn'];
            $rows[] = [
                'year'                   => (int) $item['year'],
                'cumulative_invested'    => (float) $res['principal'],
                'interest'               => (float) $item['interest_earned'],
                'combined_total'         => (float) $item['closing_balance'],
                'cumulative_withdrawals' => round($cumPayout),
            ];
        }

        $finalVal = $inputs->getPayoutFrequency() === 'cumulative'
            ? (float) $res['maturity_amount']
            : (float) $res['periodic_payout'];

        return [
            'initial_kpis' => [
                'is_dual_mode'     => false,
                'invested_compact' => CurrencyHelper::formatCompactInr($res['principal']),
                'invested_exact'   => CurrencyHelper::formatInr($res['principal']),
                'maturity_compact' => CurrencyHelper::formatCompactInr($res['total_interest']),
                'maturity_exact'   => CurrencyHelper::formatInr($res['total_interest']),
                'gain_badge_text'  => $inputs->isSenior() ? '+0.5% Senior Card' : "{$res['effective_rate']}% Card Rate",
                'corpus_compact'   => CurrencyHelper::formatCompactInr($finalVal),
                'corpus_exact'     => CurrencyHelper::formatInr($finalVal),
            ],
            'initial_schedule'  => ($this->milestoneExtractor)($rows),
            'initial_telemetry' => [],
        ];
    }
}
