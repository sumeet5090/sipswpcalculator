<?php

declare(strict_types=1);

namespace Tests\Unit;

use Controllers\RenderForAdvisorsAction;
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
        $this->assertStringContainsString('data-sidebar-page-collapsed="true"', $html);
        $this->assertStringContainsString('id="checkup-demo-banner"', $html);
        $this->assertStringContainsString('Demo: ₹75L Regular Mix', $html);
        $this->assertStringContainsString('id="checkup-sample-dropdown"', $html);
        $this->assertStringContainsString('id="checkup-header-import-btn"', $html);
        $this->assertStringContainsString('id="checkup-toggle-import-drawer-btn"', $html);
        $this->assertStringContainsString('id="checkup-import-drawer"', $html);
        $this->assertStringContainsString('Holdings &amp; Fees', $html);
        $this->assertStringContainsString('Tax Harvesting (Excel)', $html);
        $this->assertStringContainsString('3-Year Cash Plan', $html);
        $this->assertStringContainsString('Client PDF', $html);
        $this->assertStringContainsString('Family / Multi-PAN &amp; Manual Entry', $html);
        $this->assertStringNotContainsString('SEBI &amp; AMFI Compliant', $html);
        $this->assertStringContainsString('excess gains modelled at 12.5%', $html);
        $this->assertStringNotContainsString('modeled', $html);
        $this->assertStringContainsString('id="checkup-panel-cas"', $html);
        $this->assertStringContainsString('id="checkup-panel-tax"', $html);
        $this->assertStringContainsString('id="checkup-panel-buckets"', $html);
        $this->assertStringContainsString('id="checkup-panel-advisor"', $html);
        $this->assertStringContainsString('id="cas-pdf-file-input"', $html);
        $this->assertStringContainsString('id="broker-tab-coin"', $html);
        $this->assertStringContainsString('id="broker-tab-groww"', $html);
        $this->assertStringContainsString('id="broker-tab-angel"', $html);
        $this->assertStringContainsString('id="broker-tab-cas"', $html);
        $this->assertStringContainsString('id="broker-export-guide"', $html);
        $this->assertStringContainsString('id="checkup-dateless-warning"', $html);
        $this->assertStringContainsString('id="tax-dateless-warning"', $html);
        $this->assertStringContainsString('accept=".pdf,.csv,.xlsx,.xls"', $html);
        $this->assertStringContainsString('CDSL/NSDL e-CAS:', $html);
        $this->assertStringContainsString('id="download-tax-excel-btn"', $html);
        $this->assertStringContainsString('id="bucket1-amount"', $html);
        $this->assertStringContainsString('id="checkup-offline-bar"', $html);
        $this->assertStringContainsString('Your statement stays on your device and is never uploaded or saved (even works with Wi-Fi off).', $html);
        $this->assertStringContainsString('id="studio-print-pdf-btn"', $html);
        $this->assertStringContainsString('id="studio-dompdf-btn"', $html);
        $this->assertStringContainsString('id="studio-embed-code"', $html);
        $this->assertStringContainsString('id="cas-owner-select"', $html);
        $this->assertStringContainsString('id="cas-merge-toggle"', $html);
        $this->assertStringContainsString('id="fd-vs-swp-card"', $html);
        $this->assertStringContainsString('id="fd-end-corpus"', $html);
        $this->assertStringContainsString('id="swp-end-corpus"', $html);
        $this->assertStringContainsString('Official SEBI RIA Registry', $html);
        $this->assertStringContainsString('BreadcrumbList', $html);
        $this->assertStringContainsString('SoftwareApplication', $html);
        $this->assertStringContainsString('WebPage', $html);
        $this->assertStringContainsString('HowTo', $html);
        $this->assertStringContainsString('FAQPage', $html);
        $this->assertStringContainsString('Portfolio Check-up Questions &amp; Methodology', $html);
    }

    public function testStudioDirectHandoffOfflineSupportAndLightModeCompliance(): void
    {
        $pageTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/pages/portfolio-checkup.twig');
        $baseTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/layouts/base.twig');
        $chartTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/components/chart-visualization.twig');
        $pdfModalTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/components/pdf-modal.twig');
        $embedModalTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/components/embed-modal.twig');
        $swJs = (string) file_get_contents(__DIR__ . '/../../sw.js');
        $htaccess = (string) file_get_contents(__DIR__ . '/../../.htaccess');

        // Pure Light Mode & semantic design checks
        $this->assertDoesNotMatchRegularExpression('/(?<!backdrop:)bg-(?:slate|gray|zinc|neutral)-(?:900|950)\b/', $pageTwig);
        $this->assertDoesNotMatchRegularExpression('/\b(?:text|bg|border)-blue-\d+/', $pageTwig);
        $this->assertDoesNotMatchRegularExpression('/\b(?:text|bg|border)-gray-\d+/', $pageTwig);

        $sidebarTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/components/app-sidebar.twig');
        $headerTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/layouts/header.twig');

        // Middleman modal removed; direct Checkup Studio handoff lives in top nav, left rail & mobile sheet (decluttered from chart bar)
        $this->assertFileDoesNotExist(__DIR__ . '/../../src/Views/components/pro-dossier-preview-modal.twig');
        $this->assertStringNotContainsString('pro-dossier-preview-modal.twig', $baseTwig);
        $this->assertStringNotContainsString('id="chart-pro-dossier-btn"', $chartTwig);
        $this->assertStringContainsString('Portfolio Check-up', $sidebarTwig);
        $this->assertStringContainsString('Portfolio Check-up', $headerTwig);
        $this->assertStringContainsString('Portfolio Check-up', $baseTwig);
        $this->assertStringContainsString('/portfolio-checkup#advisor', $pdfModalTwig);
        $this->assertStringContainsString('/portfolio-checkup#advisor', $embedModalTwig);

        // Service worker precaches /portfolio-checkup and CSP allows self/blob worker
        $this->assertStringContainsString("'/portfolio-checkup'", $swJs);
        $this->assertStringContainsString("worker-src 'self' blob:", $htaccess);
    }

    public function testRenderForAdvisorsActionRendersCleanlyAndFollowsLightMode(): void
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

        $action = new RenderForAdvisorsAction($schemaHelper, $viewRenderer, $metaManager);
        $response = $action(new Request());

        $this->assertSame(200, $response->getStatusCode());
        $html = $response->getContent();

        $this->assertStringContainsString('id="for-advisors-page"', $html);
        $this->assertStringContainsString('Free Mutual Fund Review Tools for CAs, SEBI RIAs &amp; MFDs', $html);
        $this->assertStringContainsString('Open Portfolio Check-up', $html);
        $this->assertStringContainsString('Set Practice Branding', $html);
        $this->assertStringContainsString('Your statement stays on your device and is never uploaded or saved (even works with Wi-Fi off).', $html);
        $this->assertStringContainsString('href="/portfolio-checkup"', $html);
        $this->assertStringContainsString('/portfolio-checkup#tax', $html);
        $this->assertStringContainsString('/portfolio-checkup#buckets', $html);
        $this->assertStringContainsString('/portfolio-checkup#advisor', $html);
        $this->assertStringContainsString('Summary', $html);
        $this->assertStringContainsString('Fund Fee Checkup', $html);
        $this->assertStringContainsString('Tax-Free Switch Plan', $html);
        $this->assertStringContainsString('Oldest Shares First Lots', $html);
        $this->assertStringContainsString('3-Year Crash Safety Plan', $html);
        $this->assertStringContainsString('FD vs SWP Post-Tax', $html);
        $this->assertStringContainsString('BreadcrumbList', $html);
        $this->assertStringContainsString('SoftwareApplication', $html);
        $this->assertStringContainsString('BusinessAudience', $html);
        $this->assertStringContainsString('WebPage', $html);
        $this->assertStringContainsString('HowTo', $html);
        $this->assertStringContainsString('FAQPage', $html);
        $this->assertStringContainsString('DPDP Act 2023', $html);
        $this->assertStringContainsString('Section 198', $html);
        $this->assertStringContainsString('Section 156', $html);
        $this->assertStringContainsString('Section 393', $html);
        $this->assertStringNotContainsString('id="app-workspace-sidebar"', $html);
        $this->assertStringNotContainsString('id="header-sidebar-toggle-btn"', $html);

        $advisorsTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/pages/for-advisors.twig');
        $headerTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/layouts/header.twig');
        $footerTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/layouts/footer.twig');

        $this->assertDoesNotMatchRegularExpression('/(?<!backdrop:)bg-(?:slate|gray|zinc|neutral)-(?:900|950)\b/', $advisorsTwig);
        $this->assertDoesNotMatchRegularExpression('/\b(?:text|bg|border)-blue-\d+/', $advisorsTwig);
        $this->assertDoesNotMatchRegularExpression('/\b(?:text|bg|border)-gray-\d+/', $advisorsTwig);
        $this->assertDoesNotMatchRegularExpression('/\btext-(?:xs|sm)\b/', $advisorsTwig);
        $this->assertDoesNotMatchRegularExpression('/\bshadow-(?:2xs|xs|sm|md|lg|xl|2xl)\b/', $advisorsTwig);
        $this->assertDoesNotMatchRegularExpression('/\b(?:Engine|Suite|Studio)\b/i', $advisorsTwig);
        $this->assertStringNotContainsString('4-sheet', $advisorsTwig);
        $this->assertStringNotContainsString('FY 2025', $advisorsTwig);
        $this->assertStringContainsString('/for-advisors', $headerTwig);
        $this->assertStringContainsString('/for-advisors', $footerTwig);

        $llmsTxt = (string) file_get_contents(__DIR__ . '/../../llms.txt');
        $this->assertStringContainsString('/for-advisors', $llmsTxt);
        $this->assertStringContainsString('/portfolio-checkup', $llmsTxt);

        $stripTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/components/studio-tools-strip.twig');
        $homeTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/calculators/home.twig');
        $guideTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/calculators/calculator-guide.twig');

        $this->assertStringContainsString('/portfolio-checkup#cas', $stripTwig);
        $this->assertStringContainsString('/portfolio-checkup#tax', $stripTwig);
        $this->assertStringContainsString('/portfolio-checkup#buckets', $stripTwig);
        $this->assertStringContainsString('/portfolio-checkup#advisor', $stripTwig);
        $this->assertStringContainsString('/for-advisors', $stripTwig);
        $this->assertDoesNotMatchRegularExpression('/(?<!backdrop:)bg-(?:slate|gray|zinc|neutral)-(?:900|950)\b/', $stripTwig);
        $this->assertDoesNotMatchRegularExpression('/\b(?:text|bg|border)-(?:blue|gray)-\d+/', $stripTwig);

        $this->assertStringContainsString('components/studio-tools-strip.twig', $homeTwig);
        $this->assertStringContainsString('components/studio-tools-strip.twig', $guideTwig);
        $this->assertStringContainsString('Free CAS PDF &amp; Advisor Tools', $homeTwig);
        $this->assertStringContainsString('Portfolio Check-up &amp; Advisor Tools', $headerTwig);

        $pageTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/pages/portfolio-checkup.twig');
        $heroTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/components/page-hero.twig');
        $this->assertStringContainsString('autocomplete="off"', $pageTwig);
        $this->assertStringContainsString('Extra Fee/yr', $pageTwig);
        $this->assertStringContainsString('id="checkup-preload-offline-btn" hidden', $pageTwig);
        $this->assertStringContainsString('Prepared via <strong class="text-slate-900">sipswpcalculator.com/portfolio-checkup</strong>', $pageTwig);
        $this->assertStringNotContainsString('zero-upload', $pageTwig);
        $this->assertStringContainsString('SEBI &amp; AMFI Category Rules', $heroTwig);
        $this->assertStringNotContainsString('SEBI &amp; AMFI Compliant', $heroTwig);
        $this->assertStringContainsString('2026 Tax Rules (&#8377;1.25L Free)', $heroTwig);

        $excelTs = (string) file_get_contents(__DIR__ . '/../../assets/js/calculators/controllers/CheckupExcelExporter.ts');
        $pdfFooterTwig = (string) file_get_contents(__DIR__ . '/../../src/Views/pdf/components/callouts-footer.twig');
        $this->assertStringContainsString('Prepared via sipswpcalculator.com/portfolio-checkup', $excelTs);
        $this->assertStringContainsString('Prepared via sipswpcalculator.com/portfolio-checkup', $pdfFooterTwig);
        $this->assertStringNotContainsString('zero-upload', $excelTs);
        $this->assertStringNotContainsString('zero-upload', $pdfFooterTwig);
    }
}
