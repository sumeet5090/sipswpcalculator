<?php

declare(strict_types=1);

namespace Core;

/**
 * DemandSignalPayload
 * Readonly DTO for zero-PII Pro-Dossier & CAS X-Ray demand validation signals.
 */
readonly class DemandSignalPayload
{
    public const ALLOWED_EVENTS = [
        'modal_opened',
        'sample_selected',
        'capability_vote',
        'share_clicked',
        'feedback_submitted',
    ];

    public const ALLOWED_CAPABILITIES = [
        'cas_xray',
        'itr_harvest_excel',
        'swp_3bucket_dossier',
        'fee_only_ria',
        'none',
    ];

    public const ALLOWED_SAMPLES = [
        'live',
        'pre_retiree_regular',
        'ltcg_harvester',
        'nri_rnor_swp',
    ];

    public const ALLOWED_CHANNELS = [
        'native_share',
        'whatsapp',
        'copy_summary',
        'none',
    ];

    public const ALLOWED_BUCKETS = [
        'under_25l',
        '25l_75l',
        '75l_2cr',
        'above_2cr',
        'unknown',
    ];

    public const ALLOWED_PLANS = [
        'regular',
        'direct',
    ];

    public const ALLOWED_DEVICES = [
        'mobile',
        'desktop',
        'tablet',
    ];

    public function __construct(
        public string $eventType,
        public string $capabilityKey = 'none',
        public string $sampleProfile = 'live',
        public string $shareChannel = 'none',
        public string $calcMode = 'swp',
        public string $landingPath = '/',
        public string $corpusBucket = 'unknown',
        public string $planAssumption = 'regular',
        public string $deviceType = 'desktop',
        public string $referrerCategory = 'direct',
        public ?string $feedbackNote = null
    ) {
    }

    /**
     * @param array<string, mixed> $data
     */
    public static function fromArray(array $data): self
    {
        $eventType = self::whitelist($data['event_type'] ?? null, self::ALLOWED_EVENTS, 'modal_opened');
        $capabilityKey = self::whitelist($data['capability_key'] ?? null, self::ALLOWED_CAPABILITIES, 'none');
        $sampleProfile = self::whitelist($data['sample_profile'] ?? null, self::ALLOWED_SAMPLES, 'live');
        $shareChannel = self::whitelist($data['share_channel'] ?? null, self::ALLOWED_CHANNELS, 'none');
        $corpusBucket = self::whitelist($data['corpus_bucket'] ?? null, self::ALLOWED_BUCKETS, 'unknown');
        $planAssumption = self::whitelist($data['plan_assumption'] ?? null, self::ALLOWED_PLANS, 'regular');
        $deviceType = self::whitelist($data['device_type'] ?? null, self::ALLOWED_DEVICES, 'desktop');

        $rawCalcMode = isset($data['calc_mode']) && is_string($data['calc_mode']) ? trim($data['calc_mode']) : 'swp';
        $calcMode = $rawCalcMode !== '' ? mb_substr($rawCalcMode, 0, 32, 'UTF-8') : 'swp';

        $rawPath = isset($data['landing_path']) && is_string($data['landing_path']) ? trim($data['landing_path']) : '/';
        $landingPath = $rawPath !== '' ? mb_substr($rawPath, 0, 128, 'UTF-8') : '/';

        $rawReferrer = isset($data['referrer_category']) && is_string($data['referrer_category'])
            ? trim($data['referrer_category'])
            : 'direct';
        $referrerCategory = $rawReferrer !== '' ? mb_substr($rawReferrer, 0, 32, 'UTF-8') : 'direct';

        $feedbackNote = self::sanitizeFeedbackNote(
            isset($data['feedback_note']) && is_string($data['feedback_note']) ? $data['feedback_note'] : null
        );

        return new self(
            eventType: $eventType,
            capabilityKey: $capabilityKey,
            sampleProfile: $sampleProfile,
            shareChannel: $shareChannel,
            calcMode: $calcMode,
            landingPath: $landingPath,
            corpusBucket: $corpusBucket,
            planAssumption: $planAssumption,
            deviceType: $deviceType,
            referrerCategory: $referrerCategory,
            feedbackNote: $feedbackNote
        );
    }

    /**
     * Scrubs potential PII (email addresses, phone numbers, Indian PAN numbers) from optional feedback text.
     */
    public static function sanitizeFeedbackNote(?string $raw): ?string
    {
        if ($raw === null) {
            return null;
        }

        $clean = trim(strip_tags($raw));
        if ($clean === '') {
            return null;
        }

        $clean = preg_replace('/\s+/u', ' ', $clean) ?? $clean;
        $clean = preg_replace('/[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/i', '[redacted-email]', $clean) ?? $clean;
        $clean = preg_replace('/(?:\+?\d[\d\s\-]{8,14}\d)/', '[redacted-phone]', $clean) ?? $clean;
        $clean = preg_replace('/\b[A-Z]{5}[0-9]{4}[A-Z]\b/i', '[redacted-id]', $clean) ?? $clean;

        $truncated = mb_substr(trim($clean), 0, 240, 'UTF-8');
        return $truncated !== '' ? $truncated : null;
    }

    /**
     * @param list<string> $allowed
     */
    private static function whitelist(mixed $value, array $allowed, string $default): string
    {
        if (!is_string($value)) {
            return $default;
        }
        $normalized = strtolower(trim($value));
        return in_array($normalized, $allowed, true) ? $normalized : $default;
    }
}
