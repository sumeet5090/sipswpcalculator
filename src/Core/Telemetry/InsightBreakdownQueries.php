<?php

declare(strict_types=1);

namespace Core\Telemetry;

use PDO;

/**
 * Aggregated read queries for bucket distributions, engagement metrics,
 * Checkup Studio funnels, and operational logs backing InsightRepository.
 */
final class InsightBreakdownQueries
{
    private PDO $pdo;
    /** @var array<string, mixed> */
    private array $bucketConfig;

    /**
     * @param array<string, mixed> $bucketConfig
     */
    public function __construct(PDO $pdo, array $bucketConfig = [])
    {
        $this->pdo = $pdo;
        $this->bucketConfig = $bucketConfig;
    }

    /**
     * @param array<int|string, mixed> $buckets
     */
    private function buildCaseSql(array $buckets, string $column, string $alias = 'bucket'): string
    {
        $column = preg_replace('/[^a-zA-Z0-9_]/', '', $column);
        $alias = preg_replace('/[^a-zA-Z0-9_]/', '', $alias);

        if (empty($buckets)) {
            return "{$column} AS {$alias}";
        }
        $cases = [];
        foreach ($buckets as $b) {
            $label = str_replace("'", "''", (string) ($b['label'] ?? ''));
            if (isset($b['max'])) {
                $max = (float) $b['max'];
                $cases[] = "WHEN {$column} < {$max} THEN '{$label}'";
            } else {
                $cases[] = "ELSE '{$label}'";
            }
        }
        return "CASE " . implode(' ', $cases) . " END AS {$alias}";
    }

    /**
     * @param array<int|string, mixed> $params
     * @return array<string, mixed>
     */
    public function getBucketDistributions(string $whereClause, array $params): array
    {
        $durationCase = $this->buildCaseSql($this->bucketConfig['duration_buckets'] ?? [], 'duration', 'bucket');
        $stmt = $this->pdo->prepare("
            SELECT
                {$durationCase},
                COUNT(*) AS cnt
            FROM user_calculations
            {$whereClause} AND duration IS NOT NULL
            GROUP BY bucket
            ORDER BY MIN(duration) ASC
        ");
        $stmt->execute($params);
        $durationDist = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $corpusInrCase = $this->buildCaseSql($this->bucketConfig['corpus_buckets_inr'] ?? [], 'amount', 'bucket');
        $stmt = $this->pdo->prepare("
            SELECT
                {$corpusInrCase},
                COUNT(*) AS cnt
            FROM user_calculations
            {$whereClause} AND calc_type = :swp_type AND amount IS NOT NULL AND UPPER(COALESCE(currency, :default_curr)) = :inr_curr
            GROUP BY bucket
            ORDER BY MIN(amount) ASC
        ");
        $stmt->execute(array_merge($params, [':swp_type' => 'SWP', ':default_curr' => 'INR', ':inr_curr' => 'INR']));
        $corpusBucketsINR = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $corpusUsdCase = $this->buildCaseSql($this->bucketConfig['corpus_buckets_usd'] ?? [], 'amount', 'bucket');
        $stmt = $this->pdo->prepare("
            SELECT
                {$corpusUsdCase},
                COUNT(*) AS cnt
            FROM user_calculations
            {$whereClause} AND calc_type = :swp_type AND amount IS NOT NULL AND UPPER(COALESCE(currency, :default_curr)) != :inr_curr
            GROUP BY bucket
            ORDER BY MIN(amount) ASC
        ");
        $stmt->execute(array_merge($params, [':swp_type' => 'SWP', ':default_curr' => 'INR', ':inr_curr' => 'INR']));
        $corpusBucketsUSD = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $ambitionCase = $this->buildCaseSql($this->bucketConfig['ambition_buckets'] ?? [], 'amount', 'goal_bucket');
        $stmt = $this->pdo->prepare("
            SELECT
                {$ambitionCase},
                COUNT(*) AS cnt
            FROM user_calculations
            {$whereClause} AND amount IS NOT NULL
            GROUP BY goal_bucket
            ORDER BY MIN(amount) ASC
        ");
        $stmt->execute($params);
        $ambitionBuckets = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return [
            'durationDist' => $durationDist,
            'corpusBucketsINR' => $corpusBucketsINR,
            'corpusBucketsUSD' => $corpusBucketsUSD,
            'ambitionBuckets' => $ambitionBuckets,
        ];
    }

    /**
     * @param array<int|string, mixed> $params
     * @param array<string, mixed> $scalars
     * @return array<string, mixed>
     */
    public function getEngagementMetrics(string $whereClause, array $params, array $scalars): array
    {
        $totalInRange = (int) ($scalars['total_in_range'] ?? 0);
        $totalPdfDownloads = (int) ($scalars['total_pdf_downloads'] ?? 0);
        $totalSWPEnabled = (int) ($scalars['total_swp_enabled'] ?? 0);

        $swpAdoptionRate = $totalInRange > 0 ? round(($totalSWPEnabled / $totalInRange) * 100, 1) : 0.0;
        $tableViewedCount = (int) ($scalars['table_viewed_count'] ?? 0);
        $tableViewEngagement = $totalInRange > 0 ? round(($tableViewedCount / $totalInRange) * 100, 1) : 0.0;
        $avgFinalCorpus = (float) ($scalars['avg_final_corpus'] ?? 0);
        $avgWealthMultiplier = (float) ($scalars['avg_wealth_multiplier'] ?? 0);
        $b2bCount = (int) ($scalars['b2b_count'] ?? 0);
        $b2bAdvisorRate = $totalPdfDownloads > 0 ? round(($b2bCount / $totalPdfDownloads) * 100, 1) : 0.0;
        $inflationCount = (int) ($scalars['inflation_count'] ?? 0);
        $inflationRate = $totalInRange > 0 ? round(($inflationCount / $totalInRange) * 100, 1) : 0.0;
        $avgIterations = round((float) ($scalars['avg_iterations'] ?? 1), 1);
        $avgScrollDepth = round((float) ($scalars['avg_scroll_depth'] ?? 0), 1);
        $avgDwellTime = round((float) ($scalars['avg_dwell_time'] ?? 0), 1);

        $stmt = $this->pdo->prepare("SELECT COALESCE(device_type, 'desktop') AS device, COUNT(*) AS cnt FROM user_calculations {$whereClause} GROUP BY device ORDER BY cnt DESC");
        $stmt->execute($params);
        $deviceDist = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $stmt = $this->pdo->prepare("SELECT COALESCE(goal_mode, 'grow') AS mode, COUNT(*) AS cnt FROM user_calculations {$whereClause} GROUP BY mode ORDER BY cnt DESC");
        $stmt->execute($params);
        $goalModeDist = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $stmt = $this->pdo->prepare("SELECT COALESCE(referrer_category, 'direct') AS ref, COUNT(*) AS cnt FROM user_calculations {$whereClause} GROUP BY ref ORDER BY cnt DESC LIMIT 10");
        $stmt->execute($params);
        $referrerDist = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $stmt = $this->pdo->prepare(
            "SELECT active_studio_tab AS tab, COUNT(*) AS cnt FROM user_calculations {$whereClause} "
            . "AND active_studio_tab IS NOT NULL AND active_studio_tab != '' AND active_studio_tab != 'none' "
            . "GROUP BY tab ORDER BY cnt DESC"
        );
        $stmt->execute($params);
        $studioTabDist = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $stmt = $this->pdo->prepare(
            "SELECT strategy_starter_used AS preset, COUNT(*) AS cnt FROM user_calculations {$whereClause} "
            . "AND strategy_starter_used IS NOT NULL AND strategy_starter_used != '' AND strategy_starter_used != 'none' "
            . "GROUP BY preset ORDER BY cnt DESC"
        );
        $stmt->execute($params);
        $strategyStarterDist = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return [
            'swpAdoptionRate' => $swpAdoptionRate,
            'deviceDist' => $deviceDist,
            'goalModeDist' => $goalModeDist,
            'tableViewEngagement' => $tableViewEngagement,
            'tableViewedCount' => $tableViewedCount,
            'avgFinalCorpus' => $avgFinalCorpus,
            'avgWealthMultiplier' => $avgWealthMultiplier,
            'b2bAdvisorRate' => $b2bAdvisorRate,
            'b2bCount' => $b2bCount,
            'inflationRate' => $inflationRate,
            'inflationCount' => $inflationCount,
            'avgIterations' => $avgIterations,
            'referrerDist' => $referrerDist,
            'studioTabDist' => $studioTabDist,
            'strategyStarterDist' => $strategyStarterDist,
            'avgScrollDepth' => $avgScrollDepth,
            'avgDwellTime' => $avgDwellTime,
        ];
    }

    /**
     * Query anonymous milestone counts for /for-advisors and /portfolio-checkup.
     * Degrades cleanly to zeroes if the studio_funnel_events migration has not yet run.
     *
     * @param array<int|string, mixed> $params
     * @return array<string, array<string, int>>
     */
    public function getStudioFunnelMetrics(string $whereClause, array $params): array
    {
        $counts = [
            'for_advisors_visit' => 0,
            'checkup_open' => 0,
            'checkup_sample_load' => 0,
            'checkup_cas_parse' => 0,
            'checkup_csv_load' => 0,
            'checkup_tax_excel' => 0,
            'checkup_client_pdf' => 0,
            'checkup_print_brief' => 0,
            'checkup_embed_copy' => 0,
        ];

        $tableExists = $this->pdo->query(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'studio_funnel_events'"
        );
        if ($tableExists === false || $tableExists->fetchColumn() === false) {
            return ['studioFunnel' => $counts];
        }

        $stmt = $this->pdo->prepare(
            "SELECT event_name, COUNT(*) AS cnt FROM studio_funnel_events {$whereClause} GROUP BY event_name"
        );
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rows as $row) {
            $event = (string) ($row['event_name'] ?? '');
            if (array_key_exists($event, $counts)) {
                $counts[$event] = (int) ($row['cnt'] ?? 0);
            }
        }

        return ['studioFunnel' => $counts];
    }

    /**
     * Collects top calculator routes, Core Web Vitals averages, feature adoption counts,
     * and the latest 15 anonymized calculation/funnel events.
     *
     * @param array<int|string, mixed> $params
     * @param array<string, mixed> $scalars
     * @return array<string, mixed>
     */
    public function getDetailedOperationalMetrics(string $whereClause, array $params, array $scalars): array
    {
        $stmt = $this->pdo->prepare("
            SELECT
                CASE
                    WHEN landing_path IS NULL OR TRIM(landing_path) IN ('', '/log_insight') THEN '/'
                    ELSE TRIM(landing_path)
                END AS path,
                COUNT(*) AS cnt,
                COALESCE(SUM(CASE WHEN pdf_downloaded = 1 OR exit_action = 'excel_download' OR csv_exported = 1 OR exit_action = 'csv_download' THEN 1 ELSE 0 END), 0) AS exports
            FROM user_calculations
            {$whereClause}
            GROUP BY path
            ORDER BY cnt DESC
            LIMIT 10
        ");
        $stmt->execute($params);
        $topLandingPaths = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $recentCalcStmt = $this->pdo->prepare("
            SELECT
                created_at,
                calc_type AS event_label,
                CASE
                    WHEN landing_path IS NULL OR TRIM(landing_path) IN ('', '/log_insight') THEN '/'
                    ELSE TRIM(landing_path)
                END AS landing_path,
                COALESCE(device_type, 'desktop') AS device_type,
                COALESCE(referrer_category, 'direct') AS referrer_category,
                CASE
                    WHEN pdf_has_custom_name = 1 THEN 'B2B PDF'
                    WHEN pdf_downloaded = 1 THEN 'PDF'
                    WHEN exit_action = 'excel_download' THEN 'Excel'
                    WHEN csv_exported = 1 OR exit_action = 'csv_download' THEN 'CSV'
                    ELSE 'Calculated'
                END AS outcome,
                'calc' AS kind
            FROM user_calculations
            {$whereClause}
            ORDER BY created_at DESC, id DESC
            LIMIT 15
        ");
        $recentCalcStmt->execute($params);
        $recentEvents = $recentCalcStmt->fetchAll(PDO::FETCH_ASSOC);

        $tableExists = $this->pdo->query(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'studio_funnel_events'"
        );
        if ($tableExists !== false && $tableExists->fetchColumn() !== false) {
            $funnelStmt = $this->pdo->prepare("
                SELECT
                    created_at,
                    event_name AS event_label,
                    CASE
                        WHEN landing_path IS NULL OR TRIM(landing_path) IN ('', '/log_insight') THEN '/'
                        ELSE TRIM(landing_path)
                    END AS landing_path,
                    COALESCE(device_type, 'desktop') AS device_type,
                    COALESCE(referrer_category, 'direct') AS referrer_category,
                    'Funnel Step' AS outcome,
                    'funnel' AS kind
                FROM studio_funnel_events
                {$whereClause}
                ORDER BY created_at DESC, id DESC
                LIMIT 15
            ");
            $funnelStmt->execute($params);
            $funnelEvents = $funnelStmt->fetchAll(PDO::FETCH_ASSOC);
            if (!empty($funnelEvents)) {
                $recentEvents = array_merge($recentEvents, $funnelEvents);
                usort($recentEvents, static function (array $a, array $b): int {
                    return strcmp((string) ($b['created_at'] ?? ''), (string) ($a['created_at'] ?? ''));
                });
                $recentEvents = array_slice($recentEvents, 0, 15);
            }
        }

        foreach ($recentEvents as &$eventRow) {
            $eventRow['time_ist'] = $this->formatTimeIst((string) ($eventRow['created_at'] ?? ''));
        }
        unset($eventRow);

        return [
            'topLandingPaths' => $topLandingPaths,
            'recentActivity' => $recentEvents,
            'cwvLcpMs' => (int) round((float) ($scalars['avg_lcp_ms'] ?? 0)),
            'cwvCls' => round((float) ($scalars['avg_cls'] ?? 0), 3),
            'cwvInpMs' => (int) round((float) ($scalars['avg_inp_ms'] ?? 0)),
            'cwvSamples' => (int) ($scalars['cwv_samples'] ?? 0),
            'featureAdoption' => [
                'taxWaterfall' => (int) ($scalars['tax_waterfall_count'] ?? 0),
                'qrModal' => (int) ($scalars['qr_modal_count'] ?? 0),
                'wizard' => (int) ($scalars['wizard_count'] ?? 0),
                'scenarioDiff' => (int) ($scalars['scenario_diff_count'] ?? 0),
                'cityBenchmark' => (int) ($scalars['city_benchmark_count'] ?? 0),
                'quickAnswer' => (int) ($scalars['quick_answer_count'] ?? 0),
            ],
        ];
    }

    private function formatTimeIst(string $utcTimestamp): string
    {
        $raw = trim($utcTimestamp);
        if ($raw === '') {
            return '';
        }

        try {
            $dt = new \DateTimeImmutable($raw, new \DateTimeZone('UTC'));
            return $dt->setTimezone(new \DateTimeZone('Asia/Kolkata'))->format('d M, H:i');
        } catch (\Throwable) {
            return '';
        }
    }
}
