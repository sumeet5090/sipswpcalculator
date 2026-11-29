<?php

declare(strict_types=1);

namespace Core;

use PDO;
use Services\TelemetryPruningService;
use Services\TelemetryPruningServiceInterface;

/**
 * AnonymizedDemandLogger
 * Logs strictly zero-PII Pro-Dossier demand validation events into SQLite.
 */
class AnonymizedDemandLogger
{
    private PDO $pdo;
    private TelemetryPruningServiceInterface $pruningService;

    public function __construct(PDO $pdo, ?TelemetryPruningServiceInterface $pruningService = null)
    {
        $this->pdo = $pdo;
        $this->pruningService = $pruningService ?? new TelemetryPruningService($pdo);
    }

    public function logSignal(DemandSignalPayload $payload, ?Http\Request $request = null): void
    {
        try {
            $referrerCategory = $payload->referrerCategory;
            if ($referrerCategory === 'direct' && $request !== null) {
                $rawReferrer = $request->server('HTTP_REFERER');
                if (is_string($rawReferrer) && $rawReferrer !== '') {
                    $refLower = strtolower($rawReferrer);
                    if (str_contains($refLower, 'google.')) {
                        $referrerCategory = 'google_organic';
                    } elseif (str_contains($refLower, 'bing.')) {
                        $referrerCategory = 'bing_organic';
                    } elseif (str_contains($refLower, 'duckduckgo.')) {
                        $referrerCategory = 'duckduckgo_organic';
                    } elseif (
                        str_contains($refLower, 'perplexity.ai')
                        || str_contains($refLower, 'chatgpt.com')
                        || str_contains($refLower, 'claude.ai')
                    ) {
                        $referrerCategory = 'ai_search';
                    } elseif (
                        str_contains($refLower, 'linkedin.com')
                        || str_contains($refLower, 't.co')
                        || str_contains($refLower, 'twitter.com')
                        || str_contains($refLower, 'x.com')
                        || str_contains($refLower, 'reddit.com')
                    ) {
                        $referrerCategory = 'social';
                    }
                }
            }

            $stmt = $this->pdo->prepare("
                INSERT INTO demand_signals (
                    event_type, capability_key, sample_profile, share_channel,
                    calc_mode, landing_path, corpus_bucket, plan_assumption,
                    device_type, referrer_category, feedback_note
                ) VALUES (
                    :event_type, :capability_key, :sample_profile, :share_channel,
                    :calc_mode, :landing_path, :corpus_bucket, :plan_assumption,
                    :device_type, :referrer_category, :feedback_note
                )
            ");

            $stmt->execute([
                ':event_type' => $payload->eventType,
                ':capability_key' => $payload->capabilityKey,
                ':sample_profile' => $payload->sampleProfile,
                ':share_channel' => $payload->shareChannel,
                ':calc_mode' => $payload->calcMode,
                ':landing_path' => $payload->landingPath,
                ':corpus_bucket' => $payload->corpusBucket,
                ':plan_assumption' => $payload->planAssumption,
                ':device_type' => $payload->deviceType,
                ':referrer_category' => $referrerCategory,
                ':feedback_note' => $payload->feedbackNote,
            ]);

            $this->pruningService->opportunisticPrune(500);
        } catch (\Throwable $e) {
            error_log('AnonymizedDemandLogger Error: ' . $e->getMessage());
        }
    }
}
