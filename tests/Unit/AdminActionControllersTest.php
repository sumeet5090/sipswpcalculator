<?php

declare(strict_types=1);

namespace Tests\Unit;

use Controllers\ProcessAdminLoginAction;
use Controllers\ProcessAdminLogoutAction;
use Controllers\ShowAdminLoginAction;
use Core\AdminAuthService;
use Core\Exceptions\AuthenticationException;
use Core\Http\Request;
use Core\Http\Response;
use Core\ViewRenderer;
use PHPUnit\Framework\TestCase;
use Services\ConfigService;
use Services\RateLimiter;
use Services\SessionManager;

class AdminActionControllersTest extends TestCase
{
    public function testShowAdminLoginActionRendersLoginFormHtml(): void
    {
        $viewRenderer = $this->createMock(ViewRenderer::class);
        $sessionManager = $this->createMock(SessionManager::class);

        $sessionManager->expects($this->once())
            ->method('ensureCsrfToken')
            ->willReturn('mock_csrf');

        $viewRenderer->expects($this->once())
            ->method('render')
            ->with('admin/login', [
                'error' => '',
                'csrf_token' => 'mock_csrf',
            ])
            ->willReturn('<html>Login Form</html>');

        $action = new ShowAdminLoginAction($viewRenderer, $sessionManager);
        $request = new Request();
        $response = $action($request);

        $this->assertInstanceOf(Response::class, $response);
        $this->assertSame(200, $response->getStatusCode());
        $this->assertSame('<html>Login Form</html>', $response->getContent());
    }

    public function testProcessAdminLoginActionRedirectsOnSuccessfulPassword(): void
    {
        $sessionManager = $this->createStub(SessionManager::class);
        $authService = new AdminAuthService($sessionManager, 'secret_password');
        $viewRenderer = $this->createStub(ViewRenderer::class);

        $action = new ProcessAdminLoginAction($authService, $viewRenderer, $sessionManager);
        $request = new Request([], ['password' => 'secret_password'], ['REQUEST_METHOD' => 'POST', 'HTTPS' => 'on']);
        $response = $action($request);

        $this->assertInstanceOf(Response::class, $response);
        $this->assertSame(302, $response->getStatusCode());
        $this->assertSame('/admin_insights', $response->getHeader('Location'));
        $cookies = $response->getCookies();
        $this->assertCount(1, $cookies);
        $this->assertSame(AdminAuthService::TELEMETRY_OPT_OUT_COOKIE, $cookies[0]['name']);
        $this->assertSame('1', $cookies[0]['value']);
        $this->assertTrue($cookies[0]['secure']);
        $this->assertFalse($cookies[0]['httponly']);
    }

    public function testProcessAdminLogoutActionDestroysSessionAndRedirects(): void
    {
        $sessionManager = $this->createMock(SessionManager::class);
        $sessionManager->expects($this->once())->method('remove')->with('admin_authenticated');
        $sessionManager->expects($this->once())->method('destroy');
        $authService = new AdminAuthService($sessionManager, 'secret_password');

        $action = new ProcessAdminLogoutAction($authService);
        $response = $action(new Request([], [], ['REQUEST_METHOD' => 'POST', 'HTTPS' => 'on']));

        $this->assertInstanceOf(Response::class, $response);
        $this->assertSame(302, $response->getStatusCode());
        $this->assertSame('/admin_insights', $response->getHeader('Location'));
        $cookies = $response->getCookies();
        $this->assertCount(1, $cookies);
        $this->assertSame(AdminAuthService::TELEMETRY_OPT_OUT_COOKIE, $cookies[0]['name']);
        $this->assertSame('', $cookies[0]['value']);
        $this->assertLessThan(time(), $cookies[0]['expires']);
    }
}
