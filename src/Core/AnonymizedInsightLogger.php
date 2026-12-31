<?php

declare(strict_types=1);

namespace Core;

use PDO;
use Services\TelemetryPruningService;
use Services\TelemetryPruningServiceInterface;

/**
 * Privacy-First Anonymized Insight Logger
 *
 * Logs anonymous usage statistics without storing IP addresses or PII.
 */
class AnonymizedInsightLogger
{
    /**
     * Whitelisted zero-PII funnel event identifiers for Checkup Studio & /for-advisors.
     */
    public const FUNNEL_EVENTS = [
        'for_advisors_visit',
        'checkup_open',
        'checkup_sample_load',
        'checkup_cas_parse',
        'checkup_csv_load',
        'checkup_tax_excel',
        'checkup_client_pdf',
        'checkup_print_brief',
        'checkup_embed_copy',
    ];

    private PDO $pdo;
    private TelemetryPruningServiceInterface $pruningService;

    public function __construct(PDO $pdo, ?TelemetryPruningServiceInterface $pruningService = null)
    {
        $this->pdo = $pdo;
        $this->pruningService = $pruningService ?? new TelemetryPruningService($pdo);
    }

    public static function isValidFunnelEvent(string $eventName): bool
    {
        return in_array($eventName, self::FUNNEL_EVENTS, true);
    }

    /**
     * Logs a strictly anonymous Checkup Studio or advisor funnel milestone without PII.
     *
     * @param array<string, mixed> $meta
     */
    public function logFunnelEvent(string $eventName, array $meta = [], ?Http\Request $request = null): void
    {
        if (!self::isValidFunnelEvent($eventName)) {
            return;
        }

        try {
            $referrer = $this->extractReferrer($request);
            $rawLanding = isset($meta['landing_path']) && is_string($meta['landing_path'])
                ? trim($meta['landing_path'])
                : '/';
            $landingPath = $this->resolveLandingPath($rawLanding !== '' ? $rawLanding : '/', $request);

            $rawRefCat = isset($meta['referrer_category']) && is_string($meta['referrer_category'])
                ? mb_substr(trim($meta['referrer_category']), 0, 64, 'UTF-8')
                : 'direct';
            $referrerCategory = $this->resolveReferrerCategory(
                $rawRefCat !== '' ? $rawRefCat : 'direct',
                $referrer
            );

            $rawDevice = isset($meta['device_type']) && is_string($meta['device_type'])
                ? strtolower(trim($meta['device_type']))
                : 'desktop';
            $deviceType = $rawDevice === 'mobile' ? 'mobile' : 'desktop';

            $stmt = $this->pdo->prepare("
                INSERT INTO studio_funnel_events
                (event_name, landing_path, referrer_category, device_type)
                VALUES (:event_name, :landing_path, :referrer_category, :device_type)
            ");

            $stmt->execute([
                ':event_name' => $eventName,
                ':landing_path' => $landingPath,
                ':referrer_category' => $referrerCategory,
                ':device_type' => $deviceType,
            ]);

            $this->pruningService->opportunisticPrune(500);
        } catch (\Throwable $e) {
            error_log("AnonymizedInsightLogger Funnel Error: " . $e->getMessage());
        }
    }

    /**
     * Executes the non-blocking logging logic.
     *
     * CRITICAL: Must be called after the calculation results are displayed to the user
     * to avoid slowing down initial page load (0.7s LCP constraint).
     */
    public function logCalculation(InsightPayload $payload, ?Http\Request $request = null): void
    {
        try {
            $rawCountryCode = $request ? $request->server('HTTP_CF_IPCOUNTRY') : null;
            $countryCode = is_string($rawCountryCode) ? mb_substr(trim($rawCountryCode), 0, 10, 'UTF-8') : null;
            $referrer = $this->extractReferrer($request);
            $currency = $payload->currency ?? ($request ? (string) $request->get('currency', 'INR') : 'INR');

            $landingPath = $this->resolveLandingPath($payload->landingPath, $request);
            $referrerCategory = $this->resolveReferrerCategory($payload->referrerCategory, $referrer);

            $stmt = $this->pdo->prepare("
                INSERT INTO user_calculations 
                (calc_type, currency, amount, duration, step_up_pct, country_code, pdf_downloaded, referrer,
                 interest_rate, sip_amount, sip_duration, sip_step_up, swp_enabled, swp_withdrawal, swp_duration, swp_step_up,
                 final_corpus, total_invested, wealth_multiplier, goal_mode, device_type, table_viewed,
                 pdf_has_custom_name, inflation_enabled, interaction_count, preset_clicked, exit_action,
                 landing_path, referrer_category, utm_source, utm_medium, scroll_depth_pct, dwell_time_seconds,
                 quick_answer_viewed, faq_item_expanded, glossary_term_clicked, hud_shortcut_clicked,
                 active_studio_tab, strategy_starter_used, guided_wizard_completed, stress_test_scenario,
                 city_benchmark_city, scenario_diff_saved, csv_exported, qr_modal_opened, tax_waterfall_opened,
                 goal_pledge_created, internal_hub_clicked, cwv_lcp_ms, cwv_cls, cwv_inp_ms, connection_speed, viewport_bucket)
                VALUES (:calc_type, :currency, :amount, :duration, :step_up_pct, :country_code, :pdf_downloaded, :referrer,
                 :interest_rate, :sip_amount, :sip_duration, :sip_step_up, :swp_enabled, :swp_withdrawal, :swp_duration, :swp_step_up,
                 :final_corpus, :total_invested, :wealth_multiplier, :goal_mode, :device_type, :table_viewed,
                 :pdf_has_custom_name, :inflation_enabled, :interaction_count, :preset_clicked, :exit_action,
                 :landing_path, :referrer_category, :utm_source, :utm_medium, :scroll_depth_pct, :dwell_time_seconds,
                 :quick_answer_viewed, :faq_item_expanded, :glossary_term_clicked, :hud_shortcut_clicked,
                 :active_studio_tab, :strategy_starter_used, :guided_wizard_completed, :stress_test_scenario,
                 :city_benchmark_city, :scenario_diff_saved, :csv_exported, :qr_modal_opened, :tax_waterfall_opened,
                 :goal_pledge_created, :internal_hub_clicked, :cwv_lcp_ms, :cwv_cls, :cwv_inp_ms, :connection_speed, :viewport_bucket)
            ");

            $stmt->execute([
                ':calc_type' => $payload->calcType,
                ':currency' => $currency,
                ':amount' => $payload->amount,
                ':duration' => $payload->duration,
                ':step_up_pct' => $payload->stepUpPct,
                ':country_code' => $countryCode,
                ':pdf_downloaded' => $payload->pdfDownloaded ? 1 : 0,
                ':referrer' => $referrer,
                ':interest_rate' => $payload->interestRate,
                ':sip_amount' => $payload->sipAmount,
                ':sip_duration' => $payload->sipDuration,
                ':sip_step_up' => $payload->sipStepUp,
                ':swp_enabled' => $payload->swpEnabled,
                ':swp_withdrawal' => $payload->swpWithdrawal,
                ':swp_duration' => $payload->swpDuration,
                ':swp_step_up' => $payload->swpStepUp,
                ':final_corpus' => $payload->finalCorpus,
                ':total_invested' => $payload->totalInvested,
                ':wealth_multiplier' => $payload->wealthMultiplier,
                ':goal_mode' => $payload->goalMode,
                ':device_type' => $payload->deviceType,
                ':table_viewed' => $payload->tableViewed,
                ':pdf_has_custom_name' => $payload->pdfHasCustomName,
                ':inflation_enabled' => $payload->inflationEnabled,
                ':interaction_count' => $payload->interactionCount,
                ':preset_clicked' => $payload->presetClicked,
                ':exit_action' => $payload->exitAction,
                ':landing_path' => $landingPath,
                ':referrer_category' => $referrerCategory,
                ':utm_source' => $payload->utmSource,
                ':utm_medium' => $payload->utmMedium,
                ':scroll_depth_pct' => $payload->scrollDepthPct,
                ':dwell_time_seconds' => $payload->dwellTimeSeconds,
                ':quick_answer_viewed' => $payload->quickAnswerViewed,
                ':faq_item_expanded' => $payload->faqItemExpanded,
                ':glossary_term_clicked' => $payload->glossaryTermClicked,
                ':hud_shortcut_clicked' => $payload->hudShortcutClicked,
                ':active_studio_tab' => $payload->activeStudioTab,
                ':strategy_starter_used' => $payload->strategyStarterUsed,
                ':guided_wizard_completed' => $payload->guidedWizardCompleted,
                ':stress_test_scenario' => $payload->stressTestScenario,
                ':city_benchmark_city' => $payload->cityBenchmarkCity,
                ':scenario_diff_saved' => $payload->scenarioDiffSaved,
                ':csv_exported' => $payload->csvExported,
                ':qr_modal_opened' => $payload->qrModalOpened,
                ':tax_waterfall_opened' => $payload->taxWaterfallOpened,
                ':goal_pledge_created' => $payload->goalPledgeCreated,
                ':internal_hub_clicked' => $payload->internalHubClicked,
                ':cwv_lcp_ms' => $payload->cwvLcpMs,
                ':cwv_cls' => $payload->cwvCls,
                ':cwv_inp_ms' => $payload->cwvInpMs,
                ':connection_speed' => $payload->connectionSpeed,
                ':viewport_bucket' => $payload->viewportBucket,
            ]);

            // Opportunistic telemetry retention pruning delegated to maintenance service
            $this->pruningService->opportunisticPrune(500);
        } catch (\Throwable $e) {
            // Silently fail to ensure user experience is never impacted by logging errors
            error_log("AnonymizedInsightLogger Error: " . $e->getMessage());
        }
    }

    private function extractReferrer(?Http\Request $request): ?string
    {
        $rawReferrer = $request ? $request->server('HTTP_REFERER') : null;
        return is_string($rawReferrer) ? mb_substr($rawReferrer, 0, 512, 'UTF-8') : null;
    }

    private function resolveLandingPath(string $providedPath, ?Http\Request $request): string
    {
        $trimmed = trim($providedPath);
        if ($trimmed !== '' && $trimmed !== '/log_insight') {
            return mb_substr($trimmed, 0, 128, 'UTF-8');
        }

        if ($request !== null) {
            $uri = $request->server('REQUEST_URI');
            if (is_string($uri) && $uri !== '') {
                $parsedPath = parse_url($uri, PHP_URL_PATH);
                $cleanPath = is_string($parsedPath) && $parsedPath !== '' ? $parsedPath : '';
                if ($cleanPath !== '' && $cleanPath !== '/log_insight') {
                    return mb_substr($cleanPath, 0, 128, 'UTF-8');
                }
            }
        }

        return '/';
    }

    private function resolveReferrerCategory(string $initialCategory, ?string $referrer): string
    {
        if ($initialCategory !== 'direct' || $referrer === null) {
            return $initialCategory;
        }

        $refLower = strtolower($referrer);
        if (str_contains($refLower, 'google.')) {
            return 'google_organic';
        }
        if (str_contains($refLower, 'bing.')) {
            return 'bing_organic';
        }
        if (str_contains($refLower, 'duckduckgo.')) {
            return 'duckduckgo_organic';
        }
        if (
            str_contains($refLower, 'perplexity.ai')
            || str_contains($refLower, 'chatgpt.com')
            || str_contains($refLower, 'claude.ai')
        ) {
            return 'ai_search';
        }
        if (
            str_contains($refLower, 'linkedin.com')
            || str_contains($refLower, 't.co')
            || str_contains($refLower, 'twitter.com')
            || str_contains($refLower, 'x.com')
            || str_contains($refLower, 'reddit.com')
        ) {
            return 'social';
        }

        return $initialCategory;
    }
}
