<?php

declare(strict_types=1);

namespace Services;

use Core\CurrencyHelper;
use Core\Inputs\CalculatorInputsInterface;
use Core\InvestmentCalculator;
use Core\InvestmentInputs;
use Core\PurchasingPowerHelper;
use Services\Hydration\RetirementAndTaxHydrator;
use Services\Hydration\SavingsAndLoanHydrator;

/**
 * Computes SSR initial KPI cards, milestone breakdown schedules, and telemetry strip data
 * across both core SIP/SWP strategies and all 12 specialized calculator engines.
 */
class GuideSsrHydrationBuilder
{
    private InvestmentCalculator $calculator;
    private SavingsAndLoanHydrator $savingsAndLoanHydrator;
    private RetirementAndTaxHydrator $retirementAndTaxHydrator;

    public function __construct(?InvestmentCalculator $calculator = null)
    {
        $this->calculator = $calculator ?? new InvestmentCalculator();
        $milestoneExtractor = function (array $rows): array {
            /** @var list<array<string, mixed>> $rows */
            return $this->extractMilestoneRows($rows);
        };
        $this->savingsAndLoanHydrator = new SavingsAndLoanHydrator($milestoneExtractor);
        $this->retirementAndTaxHydrator = new RetirementAndTaxHydrator($milestoneExtractor);
    }

    /**
     * @return array{
     *     initial_kpis: array<string, mixed>,
     *     initial_schedule: list<array<string, mixed>>,
     *     initial_telemetry: array<string, mixed>
     * }
     */
    public function build(
        CalculatorInputsInterface $inputs,
        string $calculatorType,
        ?float $targetCalculatedSip
    ): array {
        if ($inputs instanceof InvestmentInputs) {
            return $this->buildCoreHydration($inputs, $calculatorType, $targetCalculatedSip);
        }

        return $this->buildSpecializedHydration($inputs);
    }

    /**
     * @return array{
     *     initial_kpis: array<string, mixed>,
     *     initial_schedule: list<array<string, mixed>>,
     *     initial_telemetry: array<string, mixed>
     * }
     */
    private function buildCoreHydration(
        InvestmentInputs $inputs,
        string $calculatorType,
        ?float $targetCalculatedSip
    ): array {
        $simInputs = ($targetCalculatedSip !== null && $calculatorType === 'target_corpus')
            ? $inputs->withSip(round($targetCalculatedSip))
            : $inputs;

        $results = $this->calculator->calculate($simInputs);
        if (empty($results)) {
            return ['initial_kpis' => [], 'initial_schedule' => [], 'initial_telemetry' => []];
        }

        $sipYears = $simInputs->getYears();
        $swpYears = $simInputs->getSwpYears();
        $totalYears = $simInputs->isSwpEnabled() ? ($sipYears + $swpYears) : $sipYears;
        $isDualMode = ($simInputs->isSwpEnabled() && $sipYears > 0);

        $lastRow = end($results);
        $totalInvested = (float) $lastRow['cumulative_invested'];
        $finalCorpus = (float) $lastRow['combined_total'];
        $totalWithdrawn = (float) ($lastRow['cumulative_withdrawals'] ?? 0.0);
        $finalGains = ($finalCorpus + $totalWithdrawn) - $totalInvested;

        $maturedRow = ($isDualMode && isset($results[$sipYears - 1]))
            ? $results[$sipYears - 1]
            : $lastRow;
        $maturedCorpus = (float) $maturedRow['combined_total'];
        $maturedInvested = (float) $maturedRow['cumulative_invested'];
        $maturedGains = max(0.0, $maturedCorpus - $maturedInvested);

        $card2Value = $isDualMode ? $maturedCorpus : $finalGains;
        $gainPct = $isDualMode
            ? ($maturedInvested > 0 ? (int) round(($maturedGains / $maturedInvested) * 100) : 0)
            : ($totalInvested > 0 ? (int) round(($finalGains / $totalInvested) * 100) : 0);

        $initialKpis = [
            'is_dual_mode'           => $isDualMode,
            'sip_years'              => $sipYears,
            'swp_years'              => $swpYears,
            'total_years'            => $totalYears,
            'invested_compact'       => CurrencyHelper::formatCompactInr($totalInvested),
            'invested_exact'         => CurrencyHelper::formatInr($totalInvested),
            'maturity_compact'       => CurrencyHelper::formatCompactInr($card2Value),
            'maturity_exact'         => CurrencyHelper::formatInr($card2Value),
            'maturity_gains_compact' => CurrencyHelper::formatCompactInr($maturedGains),
            'maturity_gain_pct'      => $gainPct,
            'withdrawn_compact'      => CurrencyHelper::formatCompactInr($totalWithdrawn),
            'withdrawn_exact'        => CurrencyHelper::formatInr($totalWithdrawn),
            'corpus_compact'         => CurrencyHelper::formatCompactInr($finalCorpus),
            'corpus_exact'           => CurrencyHelper::formatInr($finalCorpus),
            'lifetime_gains_compact' => CurrencyHelper::formatCompactInr($finalGains),
        ];

        return [
            'initial_kpis'      => $initialKpis,
            'initial_schedule'  => $this->extractMilestoneRows($results),
            'initial_telemetry' => PurchasingPowerHelper::buildTelemetry($finalCorpus, $simInputs),
        ];
    }

    /**
     * @return array{
     *     initial_kpis: array<string, mixed>,
     *     initial_schedule: list<array<string, mixed>>,
     *     initial_telemetry: array<string, mixed>
     * }
     */
    private function buildSpecializedHydration(CalculatorInputsInterface $inputs): array
    {
        return $this->savingsAndLoanHydrator->hydrate($inputs)
            ?? $this->retirementAndTaxHydrator->hydrate($inputs)
            ?? ['initial_kpis' => [], 'initial_schedule' => [], 'initial_telemetry' => []];
    }

    /**
     * Select milestone years (Year 1, every 5th year, and final year) formatted for mobile SSR cards/list.
     *
     * @param list<array<string, mixed>> $rows
     * @return list<array<string, mixed>>
     */
    private function extractMilestoneRows(array $rows): array
    {
        $totalCount = count($rows);
        if ($totalCount === 0) {
            return [];
        }

        $milestones = [];
        foreach ($rows as $row) {
            $y = (int) $row['year'];
            if ($y === 1 || $y % 5 === 0 || $y === $totalCount) {
                $withdrawals = (float) ($row['cumulative_withdrawals'] ?? 0.0);
                $milestones[] = [
                    'year'                   => $y,
                    'is_final'               => $y === $totalCount,
                    'cumulative_invested'    => CurrencyHelper::formatInr((float) $row['cumulative_invested']),
                    'combined_total'         => CurrencyHelper::formatInr((float) $row['combined_total']),
                    'interest'               => CurrencyHelper::formatInr((float) $row['interest']),
                    'cumulative_withdrawals' => CurrencyHelper::formatInr($withdrawals),
                    'has_withdrawals'        => $withdrawals > 0.0,
                ];
            }
        }

        return $milestones;
    }
}
