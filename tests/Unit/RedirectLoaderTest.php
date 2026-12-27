<?php

declare(strict_types=1);

namespace Tests\Unit;

use Core\ActionDispatcher;
use Core\Container;
use Core\Http\Request;
use Core\RedirectLoader;
use Core\Router;
use PHPUnit\Framework\TestCase;
use Services\ConfigService;

class RedirectLoaderTest extends TestCase
{
    private Router $router;

    protected function setUp(): void
    {
        $container = new Container();
        $this->router = new Router($container, new ActionDispatcher($container));

        $loader = new RedirectLoader(new ConfigService());
        $loader->loadAndRegister(__DIR__ . '/../../content/redirects.json', $this->router);
    }

    public function testBlogRedirectsHandleCleanAndLegacyPhpUrls(): void
    {
        $paths = [
            '/resource/why-flat-sips-lose-money-stepup-sip-power',
            '/resource/why-flat-sips-lose-money-stepup-sip-power.php',
        ];

        foreach ($paths as $path) {
            $response = $this->router->dispatch(new Request([], [], [
                'REQUEST_METHOD' => 'GET',
                'REQUEST_URI' => $path,
            ]));

            $this->assertSame(301, $response->getStatusCode(), "Expected 301 redirect for {$path}");
            $this->assertSame(
                '/resource/growth/20-year-wealth-blueprint-step-up-sip',
                $response->getHeader('Location'),
                "Unexpected Location header for {$path}"
            );
        }
    }

    public function testSingleSegmentStubRedirectsHandleLegacyPhpSuffix(): void
    {
        $response = $this->router->dispatch(new Request([], [], [
            'REQUEST_METHOD' => 'GET',
            'REQUEST_URI' => '/what-is-sip.php',
        ]));

        $this->assertSame(301, $response->getStatusCode());
        $this->assertSame('/sip-calculator', $response->getHeader('Location'));
    }
}
