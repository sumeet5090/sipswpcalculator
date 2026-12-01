<?php

declare(strict_types=1);

namespace Core;

/**
 * AdminDashboardPresenter
 * Transforms raw database statistics into View Models (specifically, JSON strings)
 * for the Twig view to render blindly, adhering to MVP and POLA.
 */
class AdminDashboardPresenter
{
    /** @var array<string, string> */
    private array $currencyColorMap;

    /**
     * @param array<string, string> $currencyColorMap
     */
    public function __construct(array $currencyColorMap = [])
    {
        $this->currencyColorMap = array_merge([
            'INR' => 'rgba(5, 150, 105, 0.85)', // Emerald 600
            'UNKNOWN' => 'rgba(148, 163, 184, 0.7)', // Slate 400
        ], $currencyColorMap);
    }

    /**
     * Format the raw statistics array for the Twig view.
     *
     * @param array<string, mixed> $stats
     * @return array<string, mixed>
     */
    public function formatForView(array $stats): array
    {
        $dailyVolume = $stats['dailyVolume'] ?? [];
        $currencyDist = $stats['currencyDist'] ?? [];
        $durationDist = $stats['durationDist'] ?? [];
        $ambitionBuckets = $stats['ambitionBuckets'] ?? [];

        $currencyColorMap = $this->currencyColorMap;
        $currencyColors = [];
        foreach (array_column($currencyDist, 'currency') as $c) {
            $currencyColors[] = $currencyColorMap[$c] ?? 'rgba(13, 148, 136, 0.85)'; // Teal 600
        }

        $referrerDist = $stats['referrerDist'] ?? [];
        $studioTabDist = $stats['studioTabDist'] ?? [];
        $strategyStarterDist = $stats['strategyStarterDist'] ?? [];

        $totalCalculations = (int) ($stats['totalCalculations'] ?? 0);
        $stepUpSIP = (int) ($stats['stepUpSIP'] ?? 0);
        $totalSIP = (int) ($stats['totalSIP'] ?? ($stepUpSIP + (int) ($stats['flatSIP'] ?? 0)));
        $tableViewedCount = (int) ($stats['tableViewedCount'] ?? 0);
        $b2bCount = (int) ($stats['b2bCount'] ?? 0);
        $totalPdfDownloads = (int) ($stats['totalPdfDownloads'] ?? 0);
        $totalExcelDownloads = (int) ($stats['totalExcelDownloads'] ?? 0);
        $totalCsvDownloads = (int) ($stats['totalCsvDownloads'] ?? 0);
        $totalExports = (int) ($stats['totalExports'] ?? ($totalPdfDownloads + $totalExcelDownloads + $totalCsvDownloads));
        $inflationCount = (int) ($stats['inflationCount'] ?? 0);

        $studioFunnel = is_array($stats['studioFunnel'] ?? null) ? $stats['studioFunnel'] : [];
        $forAdvisorsVisit = (int) ($studioFunnel['for_advisors_visit'] ?? 0);
        $checkupOpen = (int) ($studioFunnel['checkup_open'] ?? 0);
        $checkupSample = (int) ($studioFunnel['checkup_sample_load'] ?? 0);
        $checkupCasParse = (int) ($studioFunnel['checkup_cas_parse'] ?? 0);
        $checkupCsvLoad = (int) ($studioFunnel['checkup_csv_load'] ?? 0);
        $checkupTaxExcel = (int) ($studioFunnel['checkup_tax_excel'] ?? 0);
        $checkupClientOutputs = (int) ($studioFunnel['checkup_client_pdf'] ?? 0)
            + (int) ($studioFunnel['checkup_print_brief'] ?? 0);
        $checkupEmbedCopy = (int) ($studioFunnel['checkup_embed_copy'] ?? 0);

        $studioFunnelLabels = [
            '/for-advisors Visits',
            'Checkup Opens',
            'Sample Loaded',
            'Real CAS Parsed',
            'Manual/CSV Loaded',
            '6-Sheet Tax Excel',
            'Client PDF / Print',
            'Embed Copied',
        ];
        $studioFunnelData = [
            $forAdvisorsVisit,
            $checkupOpen,
            $checkupSample,
            $checkupCasParse,
            $checkupCsvLoad,
            $checkupTaxExcel,
            $checkupClientOutputs,
            $checkupEmbedCopy,
        ];

        $exportFunnelLabels = [
            'PDF Proposal',
            'Branded B2B PDF',
            'Excel (.xlsx)',
            'CSV Export',
            'Embed Copies',
        ];
        $exportFunnelData = [
            $totalPdfDownloads,
            $b2bCount,
            $totalExcelDownloads,
            $totalCsvDownloads,
            $checkupEmbedCopy,
        ];

        $formatLabel = static function (string $val): string {
            return ucwords(str_replace(['_', '-'], ' ', $val));
        };

        return [
            // KPI Scalars
            'totalCalculations'   => $totalCalculations,
            'avgStepUpPct'        => number_format((float) ($stats['avgStepUpPct'] ?? 0), 1),
            'stepUpSIP'           => $stepUpSIP,
            'flatSIP'             => $stats['flatSIP'] ?? 0,
            'totalSIP'            => $totalSIP,
            'tableViewEngagement' => number_format((float) ($stats['tableViewEngagement'] ?? 0), 1),
            'tableViewedCount'    => $tableViewedCount,
            'avgFinalCorpus'      => (float) ($stats['avgFinalCorpus'] ?? 0),
            'avgWealthMultiplier' => number_format((float) ($stats['avgWealthMultiplier'] ?? 0), 2),
            'b2bAdvisorRate'      => number_format((float) ($stats['b2bAdvisorRate'] ?? 0), 1),
            'b2bCount'            => $b2bCount,
            'totalPdfDownloads'   => $totalPdfDownloads,
            'totalExcelDownloads' => $totalExcelDownloads,
            'totalCsvDownloads'   => $totalCsvDownloads,
            'totalExports'        => $totalExports,
            'exportConversionRate' => number_format((float) ($stats['exportConversionRate'] ?? 0), 1),
            'inflationRate'       => number_format((float) ($stats['inflationRate'] ?? 0), 1),
            'inflationCount'      => $inflationCount,
            'avgIterations'       => number_format((float) ($stats['avgIterations'] ?? 1.0), 1),
            'avgScrollDepth'      => number_format((float) ($stats['avgScrollDepth'] ?? 0), 1),
            'avgDwellTime'        => (int) round((float) ($stats['avgDwellTime'] ?? 0)),

            // Raw (n / N) denominator captions
            'stepUpRatioText'     => "{$stepUpSIP} / {$totalSIP} SIPs with step-up > 0",
            'tableViewRatioText'  => "{$tableViewedCount} / {$totalCalculations} inspected breakdown",
            'b2bRatioText'        => "{$b2bCount} / {$totalPdfDownloads} PDFs with custom branding",
            'inflationRatioText'  => "{$inflationCount} / {$totalCalculations} adjusted for inflation",
            'exportRatioText'     => "{$totalExports} / {$totalCalculations} PDF · XLSX · CSV",

            // Chart.js JSON Payloads
            'volumeLabels'       => $this->encodeJson(array_column($dailyVolume, 'day')),
            'volumeData'         => $this->encodeJson(array_map('intval', array_column($dailyVolume, 'cnt'))),

            'currencyLabels'     => $this->encodeJson(array_column($currencyDist, 'currency')),
            'currencyData'       => $this->encodeJson(array_map('intval', array_column($currencyDist, 'cnt'))),
            'currencyColorsJson' => $this->encodeJson($currencyColors),

            'stepUpDoughnutData' => $this->encodeJson([$stats['stepUpSIP'] ?? 0, $stats['flatSIP'] ?? 0]),

            'durationLabels'     => $this->encodeJson(array_column($durationDist, 'bucket')),
            'durationData'       => $this->encodeJson(array_map('intval', array_column($durationDist, 'cnt'))),

            'ambitionLabels'     => $this->encodeJson(array_column($ambitionBuckets, 'goal_bucket')),
            'ambitionData'       => $this->encodeJson(array_map('intval', array_column($ambitionBuckets, 'cnt'))),

            'deviceLabels'       => $this->encodeJson(array_map('ucfirst', array_column($stats['deviceDist'] ?? [], 'device'))),
            'deviceData'         => $this->encodeJson(array_map('intval', array_column($stats['deviceDist'] ?? [], 'cnt'))),

            'goalModeLabels'     => $this->encodeJson(array_map('ucfirst', array_column($stats['goalModeDist'] ?? [], 'mode'))),
            'goalModeData'       => $this->encodeJson(array_map('intval', array_column($stats['goalModeDist'] ?? [], 'cnt'))),

            'referrerLabels'     => $this->encodeJson(array_map($formatLabel, array_column($referrerDist, 'ref'))),
            'referrerData'       => $this->encodeJson(array_map('intval', array_column($referrerDist, 'cnt'))),

            'studioTabLabels'    => $this->encodeJson(array_map($formatLabel, array_column($studioTabDist, 'tab'))),
            'studioTabData'      => $this->encodeJson(array_map('intval', array_column($studioTabDist, 'cnt'))),

            'strategyStarterLabels' => $this->encodeJson(array_map($formatLabel, array_column($strategyStarterDist, 'preset'))),
            'strategyStarterData'   => $this->encodeJson(array_map('intval', array_column($strategyStarterDist, 'cnt'))),

            'calcTypeLabels'        => $this->encodeJson(array_column($stats['calcTypeBreakdown'] ?? [], 'calc_type')),
            'calcTypeData'          => $this->encodeJson(array_map('intval', array_column($stats['calcTypeBreakdown'] ?? [], 'cnt'))),

            'studioFunnelLabels'    => $this->encodeJson($studioFunnelLabels),
            'studioFunnelData'      => $this->encodeJson($studioFunnelData),
            'exportFunnelLabels'    => $this->encodeJson($exportFunnelLabels),
            'exportFunnelData'      => $this->encodeJson($exportFunnelData),

            // Structured Chart Payload for Data Island
            'chartPayload' => [
                'volumeLabels'          => array_column($dailyVolume, 'day'),
                'volumeData'            => array_map('intval', array_column($dailyVolume, 'cnt')),
                'currencyLabels'        => array_column($currencyDist, 'currency'),
                'currencyData'          => array_map('intval', array_column($currencyDist, 'cnt')),
                'currencyColors'        => $currencyColors,
                'stepUpDoughnutData'    => [$stats['stepUpSIP'] ?? 0, $stats['flatSIP'] ?? 0],
                'calcTypeLabels'        => array_column($stats['calcTypeBreakdown'] ?? [], 'calc_type'),
                'calcTypeData'          => array_map('intval', array_column($stats['calcTypeBreakdown'] ?? [], 'cnt')),
                'durationLabels'        => array_column($durationDist, 'bucket'),
                'durationData'          => array_map('intval', array_column($durationDist, 'cnt')),
                'ambitionLabels'        => array_column($ambitionBuckets, 'goal_bucket'),
                'ambitionData'          => array_map('intval', array_column($ambitionBuckets, 'cnt')),
                'deviceLabels'          => array_map('ucfirst', array_column($stats['deviceDist'] ?? [], 'device')),
                'deviceData'            => array_map('intval', array_column($stats['deviceDist'] ?? [], 'cnt')),
                'goalModeLabels'        => array_map('ucfirst', array_column($stats['goalModeDist'] ?? [], 'mode')),
                'goalModeData'          => array_map('intval', array_column($stats['goalModeDist'] ?? [], 'cnt')),
                'referrerLabels'        => array_map($formatLabel, array_column($referrerDist, 'ref')),
                'referrerData'          => array_map('intval', array_column($referrerDist, 'cnt')),
                'studioTabLabels'       => array_map($formatLabel, array_column($studioTabDist, 'tab')),
                'studioTabData'         => array_map('intval', array_column($studioTabDist, 'cnt')),
                'strategyStarterLabels' => array_map($formatLabel, array_column($strategyStarterDist, 'preset')),
                'strategyStarterData'   => array_map('intval', array_column($strategyStarterDist, 'cnt')),
                'studioFunnelLabels'    => $studioFunnelLabels,
                'studioFunnelData'      => $studioFunnelData,
                'exportFunnelLabels'    => $exportFunnelLabels,
                'exportFunnelData'      => $exportFunnelData,
            ],
        ];
    }

    private function encodeJson(mixed $data): string
    {
        $json = json_encode(
            $data,
            JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE
        );
        return is_string($json) ? $json : '[]';
    }
}
