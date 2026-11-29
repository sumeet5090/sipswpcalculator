<?php

declare(strict_types=1);

namespace Tests\Unit;

use Controllers\RenderPortfolioCheckupAction;
use Core\Http\Request;
use Core\MetaManager;
use Core\SchemaHelper;
use Core\SiteConfig;
use Core\ViewRenderer;
use PHPUnit\Framework\TestCase;

final class PortfolioCheckupTest extends TestCase
{
    public function testRenderPortfolioCheckupActionRendersAllFourFreeTools(): void
    {
        $siteConfig = new SiteConfig('https://sipswpcalculator.com');
        $metaManager = new MetaManager($siteConfig);
        $schemaHelper = new SchemaHelper($siteConfig, 'Sumeet Boga', 'SIP SWP Calculator');
        $viewRenderer = new ViewRenderer(
            new \Core\ViteHelper('testing'),
            'testing',
            'https://sipswpcalculator.com',
            __DIR__ . '/../../src/Views'
        );

        $action = new RenderPortfolioCheckupAction($schemaHelper, $viewRenderer, $metaManager);
        $response = $action(new Request());

        $this->assertSame(200, $response->getStatusCode());
        $html = $response->getContent();

        $this->assertStringContainsString('id="portfolio-checkup-app"', $html);
        $this->assertStringContainsString('id="checkup-panel-cas"', $html);
        $this->assertStringContainsString('id="checkup-panel-tax"', $html);
        $this->assertStringContainsString('id="checkup-panel-buckets"', $html);
        $this->assertStringContainsString('id="checkup-panel-advisor"', $html);
        $this->assertStringContainsString('id="cas-pdf-file-input"', $html);
        $this->assertStringContainsString('id="download-tax-excel-btn"', $html);
        $this->assertStringContainsString('id="bucket1-amount"', $html);
        $this->assertStringContainsString('Official SEBI RIA Registry', $html);
        $this->assertStringContainsString('BreadcrumbList', $html);
        $this->assertStringContainsString('FAQPage', $html);
    }

    public function testPortfolioCheckupTemplateAndModalFollowLightModeAndLinkAllFourTools(): void
    {
        $pageTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/pages/portfolio-checkup.twig');
        $modalTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/components/pro-dossier-preview-modal.twig');
        $htaccess = (string) file_get_contents(__DIR__ . '/../../.htaccess');

        // Pure Light Mode & semantic design checks
        $this->assertDoesNotMatchRegularExpression('/(?<!backdrop:)bg-(?:slate|gray|zinc|neutral)-(?:900|950)\b/', $pageTwig);
        $this->assertDoesNotMatchRegularExpression('/\b(?:text|bg|border)-blue-\d+/', $pageTwig);
        $this->assertDoesNotMatchRegularExpression('/\b(?:text|bg|border)-gray-\d+/', $pageTwig);

        // Quick modal links cleanly into all 4 free tools without blurred teaser/vote poll bloat
        $this->assertStringContainsString('/portfolio-checkup#cas', $modalTwig);
        $this->assertStringContainsString('/portfolio-checkup#tax', $modalTwig);
        $this->assertStringContainsString('/portfolio-checkup#buckets', $modalTwig);
        $this->assertStringContainsString('/portfolio-checkup#advisor', $modalTwig);
        $this->assertStringContainsString('data-checkup-seed-link', $modalTwig);
        $this->assertStringNotContainsString('blur-[', $modalTwig);
        $this->assertStringNotContainsString('dossier-vote-btn', $modalTwig);

        // CSP allows self/blob Web Worker for local PDF.js parsing
        $this->assertStringContainsString("worker-src 'self' blob:", $htaccess);
    }
}
