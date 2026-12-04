<?php

declare(strict_types=1);

namespace Controllers;

use Core\AdminAuthService;
use Core\AnonymizedInsightLogger;
use Core\Http\Request;
use Core\Http\Response;
use Core\InsightPayload;

/**
 * LogInsightApiAction
 * Single Responsibility action dedicated strictly to validating and logging calculation analytics payloads.
 * Rate limiting is enforced upstream via RateLimitMiddleware.
 */
class LogInsightApiAction
{
    public const MAX_PAYLOAD_SIZE_BYTES = 65536;

    private AnonymizedInsightLogger $insightLogger;
    private ?AdminAuthService $authService;

    public function __construct(
        AnonymizedInsightLogger $insightLogger,
        ?AdminAuthService $authService = null
    ) {
        $this->insightLogger = $insightLogger;
        $this->authService = $authService;
    }

    public function __invoke(Request $request): Response
    {
        if (!$request->isPost()) {
            return new Response('Method Not Allowed', 405);
        }

        if ($this->isAdminTelemetryOptedOut($request)) {
            return new Response('', 204);
        }

        $rawBody = $request->getRawBody();
        if (strlen($rawBody) > self::MAX_PAYLOAD_SIZE_BYTES) { // 64KB limit
            return new Response('Payload Too Large', 413);
        }

        $data = $request->getParsedBody();

        if (empty($data)) {
            return new Response('Invalid payload', 400);
        }

        if (isset($data['funnel_event'])) {
            $funnelEvent = is_string($data['funnel_event']) ? trim($data['funnel_event']) : '';
            if (!AnonymizedInsightLogger::isValidFunnelEvent($funnelEvent)) {
                return new Response('Invalid funnel event', 400);
            }

            $this->insightLogger->logFunnelEvent($funnelEvent, $data, $request);

            return new Response('', 204);
        }

        if (!isset($data['calc_type'], $data['amount'], $data['duration'])) {
            return new Response('Invalid payload', 400);
        }

        $payload = InsightPayload::fromArray($data);
        $this->insightLogger->logCalculation($payload, $request);

        return new Response('', 204);
    }

    private function isAdminTelemetryOptedOut(Request $request): bool
    {
        if ($this->authService !== null) {
            return $this->authService->isTelemetryOptedOut($request);
        }

        return $request->getCookie(AdminAuthService::TELEMETRY_OPT_OUT_COOKIE) === '1';
    }
}
