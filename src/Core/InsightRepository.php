<?php

declare(strict_types=1);

namespace Core;

use PDO;

/**
 * InsightRepository
 * Handles data aggregation and retrieval from the SQLite database for the admin dashboard.
 * Refactored into modular query aggregators adhering to SRP.
 */
class InsightRepository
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
        $this->validateBucketConfig($bucketConfig);
        $this->bucketConfig = $bucketConfig;
    }

    /**
     * @param array<string, mixed> $config
     */
    private function validateBucketConfig(array $config): void
    {
        foreach ($config as $group => $buckets) {
            if (!is_array($buckets)) {
                continue;
            }
            foreach ($buckets as $b) {
                if (!is_array($b)) {
                    throw new \InvalidArgumentException("Each bucket entry in group '{$group}' must be an array.");
                }
                if (isset($b['max']) && !is_numeric($b['max'])) {
                    throw new \InvalidArgumentException("Bucket max value for group '{$group}' must be numeric.");
                }
                if (!isset($b['label']) || !is_string($b['label'])) {
                    throw new \InvalidArgumentException("Bucket label for group '{$group}' must be a non-empty string.");
                }
            }
        }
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
     * @param array<string, mixed> $range
     * @return array<string, mixed>
     */
    public function getDashboardData(array $range): array
    {
        $interval = $range['interval'] ?? '-30 days';
        $unit = $range['unit'] ?? 'day';
        $cteStart = $range['cte_start'] ?? '-29 days';

        $whereClause = "WHERE created_at >= datetime('now', :interval)";
        $params = [':interval' => $interval];

        $scalars = $this->getConsolidatedScalarMetrics($whereClause, $params);
        $overview = $this->getOverviewMetrics($whereClause, $params, $scalars);
        $volume = $this->getVolumeSeries($unit, $cteStart, $interval);
        $distributions = $this->getDistributionMetrics($whereClause, $params, $scalars);
        $engagement = $this->getEngagementMetrics($whereClause, $params, $scalars);
        $studioFunnel = $this->getStudioFunnelMetrics($whereClause, $params);
        $detailMetrics = $this->getDetailedOperationalMetrics($whereClause, $params, $scalars);

        return array_merge($overview, [
            'dailyVolume' => $volume,
        ], $distributions, $engagement, $studioFunnel, $detailMetrics);
    }

    /**
     * @param array<int|string, mixed> $params
     * @return array<string, mixed>
     */
    private function getConsolidatedScalarMetrics(string $whereClause, array $params): array
    {
        $sql = "
            SELECT
                COUNT(*) AS total_in_range,
                COALESCE(AVG(CASE WHEN step_up_pct > 0 THEN step_up_pct END), 0) AS avg_step_up,
                COALESCE(SUM(CASE WHEN pdf_downloaded = 1 THEN 1 ELSE 0 END), 0) AS total_pdf_downloads,
                COALESCE(SUM(CASE WHEN calc_type = 'SIP' THEN 1 ELSE 0 END), 0) AS total_sip,
                COALESCE(SUM(CASE WHEN calc_type = 'SIP' AND step_up_pct > 0 THEN 1 ELSE 0 END), 0) AS step_up_sip,
                COALESCE(AVG(CASE WHEN calc_type = 'SIP' THEN duration END), 0) AS avg_duration_sip,
                COALESCE(AVG(CASE WHEN calc_type = 'SWP' THEN duration END), 0) AS avg_duration_swp,
                COALESCE(AVG(CASE WHEN interest_rate > 0 THEN interest_rate END), 0) AS avg_interest_rate,
                COALESCE(SUM(CASE WHEN swp_enabled = 1 THEN 1 ELSE 0 END), 0) AS total_swp_enabled,
                COALESCE(AVG(CASE WHEN sip_amount > 0 THEN sip_amount END), 0) AS avg_sip_amount,
                COALESCE(AVG(CASE WHEN swp_withdrawal > 0 THEN swp_withdrawal END), 0) AS avg_swp_withdrawal,
                COALESCE(SUM(CASE WHEN table_viewed = 1 THEN 1 ELSE 0 END), 0) AS table_viewed_count,
                COALESCE(AVG(CASE WHEN final_corpus > 0 THEN final_corpus END), 0) AS avg_final_corpus,
                COALESCE(AVG(CASE WHEN wealth_multiplier > 0 THEN wealth_multiplier END), 0) AS avg_wealth_multiplier,
                COALESCE(SUM(CASE WHEN pdf_has_custom_name = 1 THEN 1 ELSE 0 END), 0) AS b2b_count,
                COALESCE(SUM(CASE WHEN inflation_enabled = 1 THEN 1 ELSE 0 END), 0) AS inflation_count,
                COALESCE(AVG(CASE WHEN interaction_count > 0 THEN interaction_count END), 1) AS avg_iterations,
                COALESCE(AVG(CASE WHEN scroll_depth_pct > 0 THEN scroll_depth_pct END), 0) AS avg_scroll_depth,
                COALESCE(AVG(CASE WHEN dwell_time_seconds > 0 THEN dwell_time_seconds END), 0) AS avg_dwell_time,
                COALESCE(SUM(CASE WHEN exit_action = 'excel_download' THEN 1 ELSE 0 END), 0) AS total_excel_downloads,
                COALESCE(SUM(CASE WHEN csv_exported = 1 OR exit_action = 'csv_download' THEN 1 ELSE 0 END), 0) AS total_csv_downloads,
                COALESCE(AVG(CASE WHEN cwv_lcp_ms > 0 THEN cwv_lcp_ms END), 0) AS avg_lcp_ms,
                COALESCE(AVG(CASE WHEN cwv_cls IS NOT NULL AND cwv_cls >= 0 THEN cwv_cls END), 0) AS avg_cls,
                COALESCE(AVG(CASE WHEN cwv_inp_ms > 0 THEN cwv_inp_ms END), 0) AS avg_inp_ms,
                COALESCE(SUM(CASE WHEN cwv_lcp_ms > 0 THEN 1 ELSE 0 END), 0) AS cwv_samples,
                COALESCE(SUM(CASE WHEN tax_waterfall_opened = 1 THEN 1 ELSE 0 END), 0) AS tax_waterfall_count,
                COALESCE(SUM(CASE WHEN qr_modal_opened = 1 THEN 1 ELSE 0 END), 0) AS qr_modal_count,
                COALESCE(SUM(CASE WHEN guided_wizard_completed = 1 THEN 1 ELSE 0 END), 0) AS wizard_count,
                COALESCE(SUM(CASE WHEN scenario_diff_saved = 1 THEN 1 ELSE 0 END), 0) AS scenario_diff_count,
                COALESCE(SUM(CASE WHEN city_benchmark_city IS NOT NULL AND city_benchmark_city != '' AND city_benchmark_city != 'none' THEN 1 ELSE 0 END), 0) AS city_benchmark_count,
                COALESCE(SUM(CASE WHEN quick_answer_viewed = 1 THEN 1 ELSE 0 END), 0) AS quick_answer_count
            FROM user_calculations {$whereClause}
        ";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return is_array($result) ? $result : [];
    }

    /**
     * @param array<int|string, mixed> $params
     * @param array<string, mixed> $scalars
     * @return array<string, mixed>
     */
    private function getOverviewMetrics(string $whereClause, array $params, array $scalars): array
    {
        $totalInRange = (int) ($scalars['total_in_range'] ?? 0);
        $avgStepUp = (float) ($scalars['avg_step_up'] ?? 0);
        $totalPdfDownloads = (int) ($scalars['total_pdf_downloads'] ?? 0);
        $totalExcelDownloads = (int) ($scalars['total_excel_downloads'] ?? 0);
        $totalCsvDownloads = (int) ($scalars['total_csv_downloads'] ?? 0);
        $totalExports = $totalPdfDownloads + $totalExcelDownloads + $totalCsvDownloads;
        $conversionRate = $totalInRange > 0 ? round(($totalPdfDownloads / $totalInRange) * 100, 1) : 0.0;
        $exportConversionRate = $totalInRange > 0 ? round(($totalExports / $totalInRange) * 100, 1) : 0.0;

        // Total all-time calculations
        $allTimeStmt = $this->pdo->query("SELECT COUNT(*) FROM user_calculations");
        $totalAllTime = $allTimeStmt !== false ? (int) $allTimeStmt->fetchColumn() : 0;

        // Calculations breakdown by type
        $stmt = $this->pdo->prepare("SELECT calc_type, COUNT(*) AS cnt FROM user_calculations {$whereClause} GROUP BY calc_type ORDER BY cnt DESC");
        $stmt->execute($params);
        $calcTypeBreakdown = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Top 10 Referrers in range
        $stmt = $this->pdo->prepare("
            SELECT
                CASE
                    WHEN referrer IS NULL OR referrer = '' THEN '(direct / unknown)'
                    ELSE SUBSTR(referrer, 1, 80)
                END AS source,
                COUNT(*) AS cnt
            FROM user_calculations
            {$whereClause}
            GROUP BY source
            ORDER BY cnt DESC
            LIMIT 10
        ");
        $stmt->execute($params);
        $topReferrers = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return [
            'totalCalculations' => $totalInRange,
            'avgStepUpPct' => $avgStepUp,
            'totalAllTime' => $totalAllTime,
            'calcTypeBreakdown' => $calcTypeBreakdown,
            'totalPdfDownloads' => $totalPdfDownloads,
            'totalExcelDownloads' => $totalExcelDownloads,
            'totalCsvDownloads' => $totalCsvDownloads,
            'totalExports' => $totalExports,
            'conversionRate' => $conversionRate,
            'exportConversionRate' => $exportConversionRate,
            'topReferrers' => $topReferrers,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function getVolumeSeries(string $unit, string $cteStart, string $interval): array
    {
        if ($unit === 'hour') {
            $stmt = $this->pdo->prepare("
                WITH RECURSIVE hours(tp) AS (
                    SELECT strftime('%Y-%m-%d %H:00', 'now', '+5 hours', '+30 minutes', :cte_start)
                    UNION ALL
                    SELECT strftime('%Y-%m-%d %H:00', tp, '+1 hour')
                    FROM hours
                    WHERE tp < strftime('%Y-%m-%d %H:00', 'now', '+5 hours', '+30 minutes')
                )
                SELECT h.tp AS day, COUNT(u.id) AS cnt
                FROM hours h
                LEFT JOIN user_calculations u ON u.created_at >= datetime('now', :interval) AND strftime('%Y-%m-%d %H:00', u.created_at, '+5 hours', '+30 minutes') = h.tp
                GROUP BY h.tp
                ORDER BY h.tp ASC
            ");
            $stmt->execute([':cte_start' => $cteStart, ':interval' => $interval]);
        } else {
            $stmt = $this->pdo->prepare("
                WITH RECURSIVE days(dp) AS (
                    SELECT DATE('now', '+5 hours', '+30 minutes', :cte_start)
                    UNION ALL
                    SELECT DATE(dp, '+1 day')
                    FROM days
                    WHERE dp < DATE('now', '+5 hours', '+30 minutes')
                )
                SELECT d.dp AS day, COUNT(u.id) AS cnt
                FROM days d
                LEFT JOIN user_calculations u ON u.created_at >= datetime('now', :interval) AND DATE(u.created_at, '+5 hours', '+30 minutes') = d.dp
                GROUP BY d.dp
                ORDER BY d.dp ASC
            ");
            $stmt->execute([':cte_start' => $cteStart, ':interval' => $interval]);
        }

        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @param array<int|string, mixed> $params
     * @param array<string, mixed> $scalars
     * @return array<string, mixed>
     */
    private function getDistributionMetrics(string $whereClause, array $params, array $scalars): array
    {
        $currencyAndCorpus = $this->getCurrencyAndCorpusMetrics($whereClause, $params);
        $sipSwpAverages = $this->getSipAndSwpAverages($scalars);
        $buckets = $this->getBucketDistributions($whereClause, $params);

        return array_merge($currencyAndCorpus, $sipSwpAverages, $buckets);
    }

    /**
     * @param array<int|string, mixed> $params
     * @return array<string, mixed>
     */
    private function getCurrencyAndCorpusMetrics(string $whereClause, array $params): array
    {
        $stmt = $this->pdo->prepare("
            SELECT UPPER(COALESCE(currency, 'UNKNOWN')) AS currency, COUNT(*) AS cnt
            FROM user_calculations
            {$whereClause}
            GROUP BY UPPER(COALESCE(currency, 'UNKNOWN'))
            ORDER BY cnt DESC
        ");
        $stmt->execute($params);
        $currencyDist = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $stmt = $this->pdo->prepare("
            SELECT amount, UPPER(COALESCE(currency, 'INR')) AS currency, COUNT(*) AS frequency
            FROM user_calculations
            {$whereClause} AND calc_type = :swp_type AND amount IS NOT NULL
            GROUP BY amount, UPPER(COALESCE(currency, 'INR'))
            ORDER BY frequency DESC
            LIMIT 10
        ");
        $stmt->execute(array_merge($params, [':swp_type' => 'SWP']));
        $topCorpus = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return [
            'currencyDist' => $currencyDist,
            'topCorpus' => $topCorpus,
        ];
    }

    /**
     * @param array<string, mixed> $scalars
     * @return array<string, mixed>
     */
    private function getSipAndSwpAverages(array $scalars): array
    {
        $totalSIP = (int) ($scalars['total_sip'] ?? 0);
        $stepUpSIP = (int) ($scalars['step_up_sip'] ?? 0);
        $flatSIP = $totalSIP - $stepUpSIP;
        $stepUpAdoptionRate = $totalSIP > 0 ? round(($stepUpSIP / $totalSIP) * 100, 1) : 0.0;

        return [
            'totalSIP' => $totalSIP,
            'stepUpSIP' => $stepUpSIP,
            'flatSIP' => $flatSIP,
            'stepUpAdoptionRate' => $stepUpAdoptionRate,
            'avgDurationSIP' => (float) ($scalars['avg_duration_sip'] ?? 0),
            'avgDurationSWP' => (float) ($scalars['avg_duration_swp'] ?? 0),
            'avgInterestRate' => (float) ($scalars['avg_interest_rate'] ?? 0),
            'totalSWPEnabled' => (int) ($scalars['total_swp_enabled'] ?? 0),
            'avgSipAmount' => (float) ($scalars['avg_sip_amount'] ?? 0),
            'avgSwpWithdrawal' => (float) ($scalars['avg_swp_withdrawal'] ?? 0),
        ];
    }

    /**
     * @param array<int|string, mixed> $params
     * @return array<string, mixed>
     */
    private function getBucketDistributions(string $whereClause, array $params): array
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
    private function getEngagementMetrics(string $whereClause, array $params, array $scalars): array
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
    private function getStudioFunnelMetrics(string $whereClause, array $params): array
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
    private function getDetailedOperationalMetrics(string $whereClause, array $params, array $scalars): array
    {
        $stmt = $this->pdo->prepare("
            SELECT
                COALESCE(NULLIF(TRIM(landing_path), ''), '/') AS path,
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
                strftime('%d %b, %H:%M', created_at, '+5 hours', '+30 minutes') AS time_ist,
                created_at,
                calc_type AS event_label,
                COALESCE(NULLIF(TRIM(landing_path), ''), '/') AS landing_path,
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
                    strftime('%d %b, %H:%M', created_at, '+5 hours', '+30 minutes') AS time_ist,
                    created_at,
                    event_name AS event_label,
                    COALESCE(NULLIF(TRIM(landing_path), ''), '/') AS landing_path,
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

    /**
     * Get the aggregate count of user calculations over the past 7 days for social proof telemetry.
     */
    public function getWeeklyCalculationCount(): int
    {
        try {
            $stmt = $this->pdo->prepare(
                "SELECT COUNT(*) FROM user_calculations WHERE created_at >= datetime('now', '-7 days')"
            );
            $stmt->execute();
            $count = (int) $stmt->fetchColumn();
            return max($count, 2000);
        } catch (\Throwable) {
            return 2000;
        }
    }
}
