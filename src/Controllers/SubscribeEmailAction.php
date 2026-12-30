<?php

declare(strict_types=1);

namespace Controllers;

use Core\EmailSubscriberRepository;
use Core\Http\Request;
use Core\Http\Response;

/**
 * Handles opt-in post-export email update subscriptions via POST /api/subscribe.
 */
class SubscribeEmailAction
{
    public const MAX_PAYLOAD_SIZE_BYTES = 4096;

    private EmailSubscriberRepository $repository;

    public function __construct(EmailSubscriberRepository $repository)
    {
        $this->repository = $repository;
    }

    public function __invoke(Request $request): Response
    {
        if (!$request->isPost()) {
            return Response::json([
                'ok' => false,
                'error' => 'Method Not Allowed',
            ], 405);
        }

        if (strlen($request->getRawBody()) > self::MAX_PAYLOAD_SIZE_BYTES) {
            return Response::json([
                'ok' => false,
                'error' => 'Payload Too Large',
            ], 413);
        }

        $data = $request->getParsedBody();
        $email = is_string($data['email'] ?? null) ? trim($data['email']) : '';

        if ($email === '' || strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            return Response::json([
                'ok' => false,
                'error' => 'Please enter a valid email address.',
            ], 422);
        }

        $exportType = is_string($data['export_type'] ?? null) ? trim($data['export_type']) : 'xlsx';
        $sourcePage = is_string($data['source_page'] ?? null) ? trim($data['source_page']) : '/';
        $calculatorType = is_string($data['calculator_type'] ?? null) ? trim($data['calculator_type']) : '';
        $notes = is_string($data['notes'] ?? null) ? trim($data['notes']) : '';

        try {
            $this->repository->upsertSubscriber($email, $exportType, $sourcePage, $calculatorType, $notes);
        } catch (\Throwable $e) {
            error_log('SubscribeEmailAction Error: ' . $e->getMessage());
            return Response::json([
                'ok' => false,
                'error' => 'Could not save your email right now.',
            ], 500);
        }

        if ($exportType === 'white_label_5k') {
            $message = 'Request received. We will email you within 24 hours with a sample PDF branded for your firm.';
        } elseif ($exportType === 'pro_pack') {
            $message = 'Added to the Advisor Pack waitlist. We will email you first when it opens.';
        } else {
            $message = 'Saved. We will email you only when tax rules or Excel sheets update.';
        }

        return Response::json([
            'ok' => true,
            'message' => $message,
        ], 200);
    }
}
