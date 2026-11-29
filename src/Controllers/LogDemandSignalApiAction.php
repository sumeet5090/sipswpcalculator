<?php

declare(strict_types=1);

namespace Controllers;

use Core\AnonymizedDemandLogger;
use Core\DemandSignalPayload;
use Core\Http\Request;
use Core\Http\Response;

/**
 * LogDemandSignalApiAction
 * Validates and logs zero-PII Pro-Dossier demand validation signals.
 */
class LogDemandSignalApiAction
{
    public const MAX_PAYLOAD_SIZE_BYTES = 16384;

    private AnonymizedDemandLogger $demandLogger;

    public function __construct(AnonymizedDemandLogger $demandLogger)
    {
        $this->demandLogger = $demandLogger;
    }

    public function __invoke(Request $request): Response
    {
        if (!$request->isPost()) {
            return new Response('Method Not Allowed', 405);
        }

        $rawBody = $request->getRawBody();
        if (strlen($rawBody) > self::MAX_PAYLOAD_SIZE_BYTES) {
            return new Response('Payload Too Large', 413);
        }

        $data = $request->getParsedBody();
        $rawEvent = $data['event_type'] ?? null;

        if (
            empty($data)
            || !is_string($rawEvent)
            || !in_array(strtolower(trim($rawEvent)), DemandSignalPayload::ALLOWED_EVENTS, true)
        ) {
            return new Response('Invalid payload', 400);
        }

        $payload = DemandSignalPayload::fromArray($data);
        $this->demandLogger->logSignal($payload, $request);

        return new Response('', 204);
    }
}
