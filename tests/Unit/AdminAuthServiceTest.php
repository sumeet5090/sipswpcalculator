<?php

declare(strict_types=1);

namespace Tests\Unit;

use Core\AdminAuthService;
use Core\Exceptions\AuthenticationException;
use Core\Exceptions\ConfigurationException;
use Core\Http\Request;
use Core\Http\Response;
use PHPUnit\Framework\TestCase;
use Services\SessionManager;

class AdminAuthServiceTest extends TestCase
{
    private SessionManager $sessionManager;

    protected function setUp(): void
    {
        $_SESSION = [];
        $this->sessionManager = new SessionManager();
    }

    protected function tearDown(): void
    {
        $_SESSION = [];
    }

    public function testLoginSucceedsWithCorrectPassword(): void
    {
        $service = new AdminAuthService($this->sessionManager, 'secure_password_123');

        $this->assertFalse($service->isAuthenticated());
        $service->login('secure_password_123');
        $this->assertTrue($service->isAuthenticated());
    }

    public function testLoginFailsWithIncorrectPasswordThrowsAuthenticationException(): void
    {
        $service = new AdminAuthService($this->sessionManager, 'correct_pass');

        $this->expectException(AuthenticationException::class);
        $this->expectExceptionMessage('Invalid password provided.');
        $service->login('wrong_pass');
    }

    public function testEmptyPasswordThrowsConfigurationException(): void
    {
        $service = new AdminAuthService($this->sessionManager, '');

        $this->expectException(ConfigurationException::class);
        $this->expectExceptionMessage('ADMIN_INSIGHTS_PASSWORD environment variable is missing or empty.');
        $service->login('any_pass');
    }

    public function testLogoutClearsAuthentication(): void
    {
        $service = new AdminAuthService($this->sessionManager, 'test_pass');
        $service->login('test_pass');
        $this->assertTrue($service->isAuthenticated());

        $service->logout();
        $this->assertFalse($service->isAuthenticated());
    }

    public function testIsTelemetryOptedOutDetectsSessionAndPersistentCookie(): void
    {
        $service = new AdminAuthService($this->sessionManager, 'test_pass');

        $anonymousRequest = new Request();
        $this->assertFalse($service->isTelemetryOptedOut($anonymousRequest));

        $cookieRequest = new Request(
            [],
            [],
            [],
            [],
            null,
            [AdminAuthService::TELEMETRY_OPT_OUT_COOKIE => '1']
        );
        $this->assertTrue($service->isTelemetryOptedOut($cookieRequest));

        $service->login('test_pass');
        try {
            $this->assertTrue($service->isTelemetryOptedOut($anonymousRequest));
        } finally {
            $service->logout();
        }
    }

    public function testAttachAndClearTelemetryOptOutCookie(): void
    {
        $service = new AdminAuthService($this->sessionManager, 'test_pass');
        $httpsRequest = new Request([], [], ['HTTPS' => 'on']);

        $attached = $service->attachTelemetryOptOutCookie(Response::redirect('/admin_insights'), $httpsRequest);
        $cookies = $attached->getCookies();
        $this->assertCount(1, $cookies);
        $this->assertSame(AdminAuthService::TELEMETRY_OPT_OUT_COOKIE, $cookies[0]['name']);
        $this->assertSame('1', $cookies[0]['value']);
        $this->assertGreaterThan(time() + 30000000, $cookies[0]['expires']);
        $this->assertTrue($cookies[0]['secure']);
        $this->assertFalse($cookies[0]['httponly']);
        $this->assertSame('Lax', $cookies[0]['samesite']);

        $cleared = $service->clearTelemetryOptOutCookie(Response::redirect('/admin_insights'), $httpsRequest);
        $clearedCookies = $cleared->getCookies();
        $this->assertCount(1, $clearedCookies);
        $this->assertSame(AdminAuthService::TELEMETRY_OPT_OUT_COOKIE, $clearedCookies[0]['name']);
        $this->assertSame('', $clearedCookies[0]['value']);
        $this->assertLessThan(time(), $clearedCookies[0]['expires']);
    }
}
