<?php

declare(strict_types=1);

namespace Core\Providers;

use Controllers\AdminInsightsApiAction;
use Controllers\DownloadCsvAction;
use Controllers\ErrorController;
use Controllers\GeneratePdfAction;
use Controllers\ListResourcesAction;
use Controllers\LogInsightApiAction;
use Controllers\ProcessAdminLoginAction;
use Controllers\ProcessAdminLogoutAction;
use Controllers\RenderAboutAction;
use Controllers\RenderFaqAction;
use Controllers\RenderForAdvisorsAction;
use Controllers\RenderGlossaryAction;
use Controllers\RenderGuideAction;
use Controllers\RenderHomeAction;
use Controllers\RenderPortfolioCheckupAction;
use Controllers\RenderPrivacyAction;
use Controllers\RenderTermsAction;
use Controllers\ShowAdminDashboardAction;
use Controllers\ShowAdminLoginAction;
use Controllers\ShowResourceCategoryAction;
use Controllers\ShowResourcePostAction;
use Controllers\SitemapController;
use Controllers\SubscribeEmailAction;
use Core\AdminAuthService;
use Core\AdminDashboardPresenter;
use Core\AnonymizedInsightLogger;
use Core\BlogRepository;
use Core\Container;
use Core\ContentManager;
use Core\CurrencyFormatterInterface;
use Core\EmailSubscriberRepository;
use Core\Factories\SchemaFactory;
use Core\FaqRepository;
use Core\GlossaryRepository;
use Core\InsightRepository;
use Core\InvestmentCalculator;
use Core\MetaManager;
use Core\PdfReportStylesheet;
use Core\PdfReportTableBuilder;
use Core\PdfReportTemplate;
use Core\PdfTemplateInterface;
use Core\SchemaHelper;
use Core\SiteConfig;
use Core\ViewRenderer;
use Services\ConfigService;
use Services\CsvExportService;
use Services\FilenameSanitizer;
use Services\FileRateLimitStorage;
use Services\FileUploadService;
use Services\GuideRenderer;
use Services\HtmlSanitizer;
use Services\PdfGeneratorService;
use Services\RateLimiter;
use Services\RateLimitStorageInterface;
use Services\SessionManager;
use Services\SitemapGenerator;
use Services\SpecializedReportBuilder;

class ControllerServiceProvider implements ServiceProviderInterface
{
    /**
     * @param array<string, mixed> $config
     */
    public function register(Container $container, array $config = []): void
    {
        $routesConfig = $config['routesConfig'] ?? [];

        $container->singleton(RateLimitStorageInterface::class, function () {
            return new FileRateLimitStorage();
        });

        $container->singleton(RateLimiter::class, function (Container $c) {
            return new RateLimiter($c->get(RateLimitStorageInterface::class));
        });

        $container->singleton(PdfReportStylesheet::class, function () {
            return new PdfReportStylesheet();
        });

        $container->singleton(PdfReportTableBuilder::class, function (Container $c) {
            return new PdfReportTableBuilder($c->get(CurrencyFormatterInterface::class));
        });

        $container->singleton(PdfTemplateInterface::class, function (Container $c) {
            /** @var ConfigService $configService */
            $configService = $c->get(ConfigService::class);
            $defaults = $configService->getCalculatorDefaults();
            $milestones = $defaults['milestones'] ?? null;
            return new PdfReportTemplate(
                $c->get(CurrencyFormatterInterface::class),
                $milestones,
                $c->get(PdfReportStylesheet::class),
                $c->get(PdfReportTableBuilder::class),
                $c->get(ViewRenderer::class)
            );
        });

        $container->singleton(PdfGeneratorService::class, function (Container $c) {
            return new PdfGeneratorService($c->get(PdfTemplateInterface::class));
        });

        $container->singleton(HtmlSanitizer::class, function () {
            return new HtmlSanitizer();
        });

        $container->singleton(ShowAdminDashboardAction::class, function (Container $c) {
            return new ShowAdminDashboardAction(
                $c->get(InsightRepository::class),
                $c->get(AdminDashboardPresenter::class),
                $c->get(ViewRenderer::class),
                $c->get(SessionManager::class),
                $c->get(AdminAuthService::class),
                $c->get(EmailSubscriberRepository::class)
            );
        });

        $container->singleton(FilenameSanitizer::class, function () {
            return new FilenameSanitizer();
        });

        $container->singleton(ShowAdminLoginAction::class, function (Container $c) {
            return new ShowAdminLoginAction(
                $c->get(ViewRenderer::class),
                $c->get(SessionManager::class)
            );
        });

        $container->singleton(ProcessAdminLoginAction::class, function (Container $c) {
            return new ProcessAdminLoginAction(
                $c->get(AdminAuthService::class),
                $c->get(ViewRenderer::class),
                $c->get(SessionManager::class)
            );
        });

        $container->singleton(ProcessAdminLogoutAction::class, function (Container $c) {
            return new ProcessAdminLogoutAction(
                $c->get(AdminAuthService::class)
            );
        });

        $container->singleton(LogInsightApiAction::class, function (Container $c) {
            return new LogInsightApiAction(
                $c->get(AnonymizedInsightLogger::class),
                $c->get(AdminAuthService::class)
            );
        });

        $container->singleton(SubscribeEmailAction::class, function (Container $c) {
            return new SubscribeEmailAction($c->get(EmailSubscriberRepository::class));
        });

        $container->singleton(AdminInsightsApiAction::class, function (Container $c) {
            return new AdminInsightsApiAction(
                $c->get(InsightRepository::class),
                $c->get(AdminDashboardPresenter::class),
                $c->get(EmailSubscriberRepository::class)
            );
        });

        $container->singleton(RenderHomeAction::class, function (Container $c) {
            return new RenderHomeAction(
                $c->get(MetaManager::class),
                $c->get(ConfigService::class),
                $c->get(FaqRepository::class),
                $c->get(ViewRenderer::class),
                $c->get(SchemaFactory::class),
                $c->get(InsightRepository::class),
                $c->get(InvestmentCalculator::class)
            );
        });

        $container->singleton(DownloadCsvAction::class, function (Container $c) {
            return new DownloadCsvAction(
                $c->get(InvestmentCalculator::class),
                $c->get(ConfigService::class),
                $c->get(CsvExportService::class),
                $c->get(CurrencyFormatterInterface::class),
                $c->get(SpecializedReportBuilder::class)
            );
        });

        $container->singleton(FileUploadService::class, function () {
            return new FileUploadService();
        });

        $container->singleton(GeneratePdfAction::class, function (Container $c) {
            return new GeneratePdfAction(
                $c->get(PdfGeneratorService::class),
                $c->get(ConfigService::class),
                $c->get(FileUploadService::class),
                $c->get(HtmlSanitizer::class),
                $c->get(InvestmentCalculator::class),
                $c->get(CurrencyFormatterInterface::class),
                $c->get(FilenameSanitizer::class),
                $c->get(SpecializedReportBuilder::class)
            );
        });

        $container->singleton(SitemapGenerator::class, function (Container $c) use ($routesConfig) {
            return new SitemapGenerator(
                $c->get(BlogRepository::class),
                $c->get(SiteConfig::class),
                $routesConfig,
                $c->get(ContentManager::class)
            );
        });

        $container->singleton(\Services\SitemapGeneratorInterface::class, function (Container $c) {
            return $c->get(SitemapGenerator::class);
        });

        $container->singleton(SitemapController::class, function (Container $c) {
            return new SitemapController(
                $c->get(\Services\SitemapGeneratorInterface::class),
                $c->get(ViewRenderer::class)
            );
        });

        $container->singleton(ErrorController::class, function (Container $c) {
            $env = (string) \Core\Env::get('ENVIRONMENT', 'production');
            return new ErrorController($c->get(ViewRenderer::class), $env);
        });

        $container->singleton(ListResourcesAction::class, function (Container $c) {
            return new ListResourcesAction(
                $c->get(BlogRepository::class),
                $c->get(SchemaHelper::class),
                $c->get(MetaManager::class),
                $c->get(ViewRenderer::class)
            );
        });

        $container->singleton(ShowResourceCategoryAction::class, function (Container $c) {
            return new ShowResourceCategoryAction(
                $c->get(BlogRepository::class),
                $c->get(SchemaHelper::class),
                $c->get(MetaManager::class),
                $c->get(SiteConfig::class),
                $c->get(ViewRenderer::class)
            );
        });

        $container->singleton(ShowResourcePostAction::class, function (Container $c) {
            return new ShowResourcePostAction(
                $c->get(ContentManager::class),
                $c->get(BlogRepository::class),
                $c->get(MetaManager::class),
                $c->get(SchemaFactory::class),
                $c->get(SiteConfig::class),
                $c->get(ViewRenderer::class)
            );
        });

        $container->singleton(RenderAboutAction::class, function (Container $c) {
            return new RenderAboutAction(
                $c->get(MetaManager::class),
                $c->get(ViewRenderer::class)
            );
        });

        $container->singleton(RenderFaqAction::class, function (Container $c) {
            return new RenderFaqAction(
                $c->get(FaqRepository::class),
                $c->get(ViewRenderer::class),
                $c->get(MetaManager::class)
            );
        });

        $container->singleton(RenderGlossaryAction::class, function (Container $c) {
            return new RenderGlossaryAction(
                $c->get(GlossaryRepository::class),
                $c->get(SchemaHelper::class),
                $c->get(ViewRenderer::class),
                $c->get(MetaManager::class)
            );
        });

        $container->singleton(RenderPortfolioCheckupAction::class, function (Container $c) {
            return new RenderPortfolioCheckupAction(
                $c->get(SchemaHelper::class),
                $c->get(ViewRenderer::class),
                $c->get(MetaManager::class)
            );
        });

        $container->singleton(RenderForAdvisorsAction::class, function (Container $c) {
            return new RenderForAdvisorsAction(
                $c->get(SchemaHelper::class),
                $c->get(ViewRenderer::class),
                $c->get(MetaManager::class)
            );
        });

        $container->singleton(RenderPrivacyAction::class, function (Container $c) {
            return new RenderPrivacyAction(
                $c->get(SchemaHelper::class),
                $c->get(ViewRenderer::class),
                $c->get(MetaManager::class)
            );
        });

        $container->singleton(RenderTermsAction::class, function (Container $c) {
            return new RenderTermsAction(
                $c->get(SchemaHelper::class),
                $c->get(ViewRenderer::class),
                $c->get(MetaManager::class)
            );
        });

        $container->singleton(RenderGuideAction::class, function (Container $c) {
            return new RenderGuideAction(
                $c->get(\Services\GuideRendererInterface::class)
            );
        });

        $container->singleton(\Controllers\RenderEmbedAction::class, function (Container $c) {
            return new \Controllers\RenderEmbedAction(
                $c->get(\Services\GuideRendererInterface::class)
            );
        });
    }
}
