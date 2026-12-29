<?php

declare(strict_types=1);

namespace Controllers;

use Core\AdminDashboardPresenter;
use Core\DashboardConfig;
use Core\EmailSubscriberRepository;
use Core\Env;
use Core\Http\Request;
use Core\Http\Response;
use Core\InsightRepository;

/**
 * Bearer-authenticated, strictly zero-PII JSON endpoint exposing live site insights for MCP/analytics.
 */
class AdminInsightsApiAction
{
    private InsightRepository $insightRepository;
    private AdminDashboardPresenter $presenter;
    private EmailSubscriberRepository $subscriberRepository;
    private string $configuredToken;

    public function __construct(
        InsightRepository $insightRepository,
        AdminDashboardPresenter $presenter,
        EmailSubscriberRepository $subscriberRepository,
        ?string $configuredToken = null
    ) {
        $this->insightRepository = $insightRepository;
        $this->presenter = $presenter;
        $this->subscriberRepository = $subscriberRepository;
        $this->configuredToken = $configuredToken !== null
            ? trim($configuredToken)
            : trim((string) Env::get('ADMIN_INSIGHTS_API_TOKEN', ''));
    }

    public function __invoke(Request $request): Response
    {
        if (!$request->isGet()) {
            return Response::json([
                'ok' => false,
                'error' => 'Method Not Allowed',
            ], 405);
        }

        if ($this->configuredToken === '') {
            return Response::json([
                'ok' => false,
                'error' => 'Insights API token is not configured.',
            ], 503);
        }

        $providedToken = $this->extractProvidedToken($request);
        if ($providedToken === '' || !hash_equals($this->configuredToken, $providedToken)) {
            return Response::json([
                'ok' => false,
                'error' => 'Unauthorized',
            ], 401);
        }

        $rangeKey = (string) $request->get('range', '1m');
        $timeRanges = DashboardConfig::TIME_RANGES;
        if (!isset($timeRanges[$rangeKey])) {
            return Response::json([
                'ok' => false,
                'error' => 'Invalid range. Allowed: ' . implode(', ', array_keys($timeRanges)),
            ], 400);
        }

        $currentRange = $timeRanges[$rangeKey];
        $stats = $this->insightRepository->getDashboardData($currentRange);
        $vm = $this->presenter->formatForView($stats);
        $subscribers = $this->subscriberRepository->getAggregateCounts();

        return Response::json([
            'ok' => true,
            'range' => [
                'key' => $rangeKey,
                'label' => $currentRange['label'],
            ],
            'generatedAtUtc' => gmdate('c'),
            'overview' => [
                'totalAllTime' => $vm['totalAllTime'],
                'totalCalculations' => $vm['totalCalculations'],
                'avgStepUpPct' => $vm['avgStepUpPct'],
                'tableViewEngagementPct' => $vm['tableViewEngagement'],
                'avgWealthMultiplier' => $vm['avgWealthMultiplier'],
                'b2bAdvisorRatePct' => $vm['b2bAdvisorRate'],
                'inflationRatePct' => $vm['inflationRate'],
                'avgIterations' => $vm['avgIterations'],
                'exportConversionRatePct' => $vm['exportConversionRate'],
                'avgDwellTimeSec' => $vm['avgDwellTime'],
                'totalPdfDownloads' => $vm['totalPdfDownloads'],
                'totalExcelDownloads' => $vm['totalExcelDownloads'],
                'totalCsvDownloads' => $vm['totalCsvDownloads'],
                'totalExports' => $vm['totalExports'],
            ],
            'financialProfile' => [
                'avgSip' => $vm['avgSipFormatted'],
                'avgSwp' => $vm['avgSwpFormatted'],
                'avgCorpus' => $vm['avgCorpusFormatted'],
                'avgInterestRatePct' => $vm['avgInterestRate'],
                'avgDurationSipYears' => $vm['avgDurationSIP'],
                'avgDurationSwpYears' => $vm['avgDurationSWP'],
                'swpAdoptionRatePct' => $vm['swpAdoptionRate'],
                'totalSwpEnabled' => $vm['totalSWPEnabled'],
            ],
            'funnelSummary' => $vm['funnelSummary'],
            'subscribers' => $subscribers,
            'topLandingPaths' => $vm['topLandingPaths'],
            'topReferrers' => $vm['topReferrers'],
            'currencySummary' => $vm['currencySummary'],
            'featureAdoption' => $vm['featureAdoption'],
            'cwv' => [
                'samples' => $vm['cwvSamples'],
                'lcpMs' => $vm['cwvLcpMs'],
                'cls' => $vm['cwvCls'],
                'inpMs' => $vm['cwvInpMs'],
                'lcpGood' => $vm['cwvLcpGood'],
                'clsGood' => $vm['cwvClsGood'],
                'inpGood' => $vm['cwvInpGood'],
            ],
            'recentActivity' => $vm['recentActivity'],
        ], 200);
    }

    private function extractProvidedToken(Request $request): string
    {
        $authCandidates = [
            $request->server('HTTP_AUTHORIZATION', ''),
            $request->server('REDIRECT_HTTP_AUTHORIZATION', ''),
            $request->server('Authorization', ''),
        ];

        foreach ($authCandidates as $rawHeader) {
            if (!is_string($rawHeader) || $rawHeader === '') {
                continue;
            }
            if (preg_match('/^Bearer\s+(.+)$/i', trim($rawHeader), $matches) === 1) {
                return trim($matches[1]);
            }
        }

        $fallbackHeader = $request->server('HTTP_X_INSIGHTS_TOKEN', '');
        return is_string($fallbackHeader) ? trim($fallbackHeader) : '';
    }
}
