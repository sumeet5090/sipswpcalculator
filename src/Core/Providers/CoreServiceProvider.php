<?php

declare(strict_types=1);

namespace Core\Providers;

use Core\AdminAuthService;
use Core\Container;
use Core\ContentManager;
use Core\DatabaseMigrator;
use Core\Env;
use Core\InvestmentCalculator;
use Core\SiteConfig;
use Core\Strategies\StrategyFactory;
use Core\ViewRenderer;
use Core\ViteHelper;
use Parsedown;
use PDO;
use Services\ConfigService;
use Services\ConfigServiceInterface;
use Services\CsvExportService;
use Services\HtmlHeadingEnhancer;
use Services\SessionManager;
use Services\SessionManagerInterface;

class CoreServiceProvider implements ServiceProviderInterface
{
    /**
     * @param array<string, mixed> $config
     */
    public function register(Container $container, array $config = []): void
    {
        $appUrl = (string) Env::get('APP_URL', 'https://sipswpcalculator.com');
        $environment = (string) Env::get('ENVIRONMENT', 'development');
        $defaultDbPath = __DIR__ . '/../../../database/database.sqlite';
        $sharedCandidates = [
            dirname(__DIR__, 4) . '/shared/database.sqlite',
            dirname(__DIR__, 3) . '/shared/database.sqlite',
        ];
        foreach ($sharedCandidates as $candidate) {
            if (file_exists($candidate) || file_exists(dirname($candidate))) {
                if (file_exists($candidate)) {
                    $defaultDbPath = $candidate;
                    break;
                }
            }
        }
        $dbPath = (string) Env::get('DB_PATH', $defaultDbPath);

        $container->singleton(PDO::class, function () use ($dbPath) {
            $dir = dirname($dbPath);
            if (!file_exists($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
                throw new \RuntimeException("Failed to create database directory: {$dir}");
            }
            if (!file_exists($dbPath) && touch($dbPath) === false) {
                throw new \RuntimeException("Failed to create database file: {$dbPath}");
            }
            $pdo = new PDO('sqlite:' . $dbPath, null, null, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_TIMEOUT => 5,
            ]);
            $pdo->exec('PRAGMA journal_mode = WAL;');
            $pdo->exec('PRAGMA synchronous = NORMAL;');
            $pdo->exec('PRAGMA busy_timeout = 5000;');
            $pdo->exec('PRAGMA foreign_keys = ON;');
            return $pdo;
        });

        $container->singleton(SiteConfig::class, function () use ($appUrl) {
            return new SiteConfig($appUrl);
        });

        $container->singleton(ViteHelper::class, function () use ($environment) {
            return new ViteHelper($environment);
        });

        $container->singleton(ConfigService::class, function () {
            return new ConfigService(__DIR__ . '/../../../content/calculator_defaults.json');
        });

        $container->singleton(ConfigServiceInterface::class, function (Container $c) {
            return $c->get(ConfigService::class);
        });

        $container->singleton(CsvExportService::class, function () {
            return new CsvExportService();
        });

        $container->singleton(\Services\CsvExportServiceInterface::class, function (Container $c) {
            return $c->get(CsvExportService::class);
        });

        $container->singleton(SessionManager::class, function () {
            return new SessionManager();
        });

        $container->singleton(SessionManagerInterface::class, function (Container $c) {
            return $c->get(SessionManager::class);
        });

        $container->singleton(\Core\CurrencyFormatterInterface::class, function () {
            return new \Core\CurrencyHelper();
        });

        $container->singleton(\Core\Twig\AppTwigExtension::class, function (Container $c) {
            return new \Core\Twig\AppTwigExtension(
                $c->get(ViteHelper::class),
                $c->get(\Core\CurrencyFormatterInterface::class)
            );
        });

        $container->singleton(ViewRenderer::class, function (Container $c) use ($environment, $appUrl) {
            $viewsDir = __DIR__ . '/../../Views';
            $cacheDir = __DIR__ . '/../../../var/cache/twig';
            /** @var AdminAuthService $authService */
            $authService = $c->get(AdminAuthService::class);
            return new ViewRenderer(
                $c->get(ViteHelper::class),
                $environment,
                $appUrl,
                $viewsDir,
                file_exists($cacheDir) ? $cacheDir : null,
                $c->get(\Core\CurrencyFormatterInterface::class),
                $c->get(\Core\Twig\AppTwigExtension::class),
                static fn(\Core\Http\Request $request): bool => $authService->isTelemetryOptedOut($request)
            );
        });

        $container->singleton(Parsedown::class, function () {
            return new Parsedown();
        });

        $container->singleton(HtmlHeadingEnhancer::class, function () {
            return new HtmlHeadingEnhancer();
        });

        $container->singleton(ContentManager::class, function (Container $c) {
            return new ContentManager(
                $c->get(Parsedown::class),
                __DIR__ . '/../../../content',
                $c->get(HtmlHeadingEnhancer::class)
            );
        });

        $container->singleton(DatabaseMigrator::class, function (Container $c) {
            return new DatabaseMigrator($c->get(PDO::class));
        });

        $container->singleton(\Core\EmailSubscriberRepository::class, function (Container $c) {
            return new \Core\EmailSubscriberRepository($c->get(PDO::class));
        });

        $container->singleton(AdminAuthService::class, function (Container $c) {
            return new AdminAuthService(
                $c->get(SessionManager::class),
                (string) Env::get('ADMIN_INSIGHTS_PASSWORD', '')
            );
        });

        $container->singleton(InvestmentCalculator::class, function () {
            return new InvestmentCalculator();
        });

        $container->singleton(StrategyFactory::class, function (Container $c) {
            return new StrategyFactory(
                $c->get(ConfigService::class),
                null,
                fn(string $class) => $c->has($class) ? $c->get($class) : null
            );
        });

        $container->singleton(\Core\Middleware\SessionMiddleware::class, function (Container $c) {
            return new \Core\Middleware\SessionMiddleware($c->get(SessionManager::class));
        });

        $container->singleton(\Core\Middleware\HoneypotMiddleware::class, function () {
            return new \Core\Middleware\HoneypotMiddleware();
        });

        $container->singleton(\Core\Middleware\AdminCsrfMiddleware::class, function (Container $c) {
            return new \Core\Middleware\AdminCsrfMiddleware(
                $c->get(SessionManager::class),
                $c->get(ViewRenderer::class)
            );
        });

        $container->singleton(\Core\Middleware\AdminAuthMiddleware::class, function (Container $c) {
            return new \Core\Middleware\AdminAuthMiddleware(
                $c->get(AdminAuthService::class),
                $c->get(ViewRenderer::class),
                $c->get(SessionManager::class)
            );
        });

        $container->singleton('middleware.ratelimit.pdf', function (Container $c) {
            return new \Core\Middleware\RateLimitMiddleware(
                $c->get(\Services\RateLimiter::class),
                $c->get(ConfigService::class),
                'pdf_generation',
                'sipswp_rate_limits',
                'Too many requests. Please wait a minute before generating another PDF.'
            );
        });

        $container->singleton('middleware.ratelimit.insight', function (Container $c) {
            return new \Core\Middleware\RateLimitMiddleware(
                $c->get(\Services\RateLimiter::class),
                $c->get(ConfigService::class),
                'log_insight',
                'sipswp_log_limits',
                'Rate limit exceeded'
            );
        });

        $container->singleton('middleware.ratelimit.subscribe', function (Container $c) {
            return new \Core\Middleware\RateLimitMiddleware(
                $c->get(\Services\RateLimiter::class),
                $c->get(ConfigService::class),
                'email_subscribe',
                'sipswp_subscribe_limits',
                'Too many requests. Please wait a minute.'
            );
        });

        $container->singleton('middleware.ratelimit.insights_api', function (Container $c) {
            return new \Core\Middleware\RateLimitMiddleware(
                $c->get(\Services\RateLimiter::class),
                $c->get(ConfigService::class),
                'admin_insights_api',
                'sipswp_insights_api_limits',
                'Rate limit exceeded'
            );
        });

        $container->singleton('middleware.ratelimit.admin_auth', function (Container $c) {
            return new \Core\Middleware\RateLimitMiddleware(
                $c->get(\Services\RateLimiter::class),
                $c->get(ConfigService::class),
                'admin_auth',
                'sipswp_admin_auth',
                'Too many login attempts. Please wait 5 minutes before trying again.'
            );
        });

        $container->singleton(\Core\ActionDispatcher::class, function (Container $c) {
            return new \Core\ActionDispatcher($c);
        });

        $container->singleton(\Core\Router::class, function (Container $c) {
            return new \Core\Router($c, $c->get(\Core\ActionDispatcher::class));
        });

        $container->singleton(\Core\RedirectLoader::class, function (Container $c) {
            return new \Core\RedirectLoader($c->get(ConfigService::class));
        });
    }
}
