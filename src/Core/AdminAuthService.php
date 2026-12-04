<?php

declare(strict_types=1);

namespace Core;

use Core\Exceptions\AuthenticationException;
use Core\Exceptions\ConfigurationException;
use Core\Http\Request;
use Core\Http\Response;
use Services\SessionManagerInterface;

/**
 * AdminAuthService
 * Handles authentication and session management for the admin dashboard.
 */
class AdminAuthService
{
    public const TELEMETRY_OPT_OUT_COOKIE = 'sipswp_admin_optout';
    public const TELEMETRY_OPT_OUT_TTL_SECONDS = 31536000;
    private SessionManagerInterface $sessionManager;
    private string $adminPassword;

    public function __construct(SessionManagerInterface $sessionManager, string $adminPassword = '')
    {
        $this->sessionManager = $sessionManager;
        $this->adminPassword = $adminPassword;
    }

    /**
     * Check if the user is authenticated.
     */
    public function isAuthenticated(): bool
    {
        return $this->sessionManager->has('admin_authenticated');
    }

    /**
     * Attempt to log in with the provided password.
     *
     * @throws AuthenticationException
     * @throws ConfigurationException
     */
    public function login(string $password): void
    {
        if ($this->adminPassword === '') {
            throw new ConfigurationException('ADMIN_INSIGHTS_PASSWORD environment variable is missing or empty.');
        }

        if (hash_equals($this->adminPassword, $password)) {
            if (session_status() === PHP_SESSION_ACTIVE) {
                session_regenerate_id(true);
            }
            $this->sessionManager->set('admin_authenticated', true);
            return;
        }

        throw new AuthenticationException('Invalid password provided.');
    }

    /**
     * Log out the current user.
     */
    public function logout(): void
    {
        $this->sessionManager->remove('admin_authenticated');
        $this->sessionManager->destroy();
    }

    /**
     * Check whether telemetry should be excluded for this request via active admin session or persistent opt-out cookie.
     */
    public function isTelemetryOptedOut(Request $request): bool
    {
        return $this->isAuthenticated()
            || $request->getCookie(self::TELEMETRY_OPT_OUT_COOKIE) === '1';
    }

    /**
     * Persist a non-privileged device cookie so admin browsers are excluded from telemetry across sessions.
     */
    public function attachTelemetryOptOutCookie(Response $response, Request $request): Response
    {
        // Keep HttpOnly false because no auth privilege is granted and SW/BFCache pages also inspect this flag client-side.
        return $response->withCookie(
            self::TELEMETRY_OPT_OUT_COOKIE,
            '1',
            time() + self::TELEMETRY_OPT_OUT_TTL_SECONDS,
            '/',
            '',
            $request->isHttps(),
            false,
            'Lax'
        );
    }

    /**
     * Expire the persistent device telemetry opt-out cookie on explicit admin logout.
     */
    public function clearTelemetryOptOutCookie(Response $response, ?Request $request = null): Response
    {
        return $response->withoutCookie(
            self::TELEMETRY_OPT_OUT_COOKIE,
            '/',
            '',
            $request?->isHttps() ?? false,
            false,
            'Lax'
        );
    }
}
