<?php

declare(strict_types=1);

namespace Tests\Unit;

use Core\IndexNowUrlResolver;
use PHPUnit\Framework\TestCase;

class IndexNowUrlResolverTest extends TestCase
{
    private IndexNowUrlResolver $resolver;

    protected function setUp(): void
    {
        $this->resolver = new IndexNowUrlResolver();
    }

    public function testExtractUrlsFromSitemapXmlFiltersHostAndDeduplicates(): void
    {
        $xml = <<<XML
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>https://sipswpcalculator.com/</loc>
    <image:image><image:loc>https://sipswpcalculator.com/assets/og-image-main.jpg</image:loc></image:image>
  </url>
  <url><loc>https://sipswpcalculator.com/swp-calculator</loc></url>
  <url><loc>https://sipswpcalculator.com/swp-calculator</loc></url>
  <url><loc>https://example.com/ignored</loc></url>
  <url><loc>ftp://sipswpcalculator.com/ignored</loc></url>
</urlset>
XML;

        $urls = $this->resolver->extractUrlsFromSitemapXml($xml);

        $this->assertSame([
            'https://sipswpcalculator.com/',
            'https://sipswpcalculator.com/swp-calculator',
        ], $urls);
    }

    public function testResolveUrlsMapsCalculatorsBlogsAndCorePages(): void
    {
        $result = $this->resolver->resolveUrlsFromChangedFiles([
            'content/calculators/swp-calculator.md',
            'content/blog/comparison/swp-vs-annuity-2026.md',
            'src/Views/pages/portfolio-checkup.twig',
            'src/Views/pages/for-advisors.twig',
        ]);

        $this->assertFalse($result['needsFullSitemap']);
        $this->assertSame([
            'https://sipswpcalculator.com/swp-calculator',
            'https://sipswpcalculator.com/resource/comparison/swp-vs-annuity-2026',
            'https://sipswpcalculator.com/portfolio-checkup',
            'https://sipswpcalculator.com/for-advisors',
        ], $result['urls']);
    }

    public function testResolveUrlsFlagsGlobalMetadataFilesForFullSitemap(): void
    {
        $result = $this->resolver->resolveUrlsFromChangedFiles([
            'content/meta_pages.json',
            'src/Core/DateConstants.php',
        ]);

        $this->assertTrue($result['needsFullSitemap']);
        $this->assertSame([], $result['urls']);
    }

    public function testResolveUrlsSkipsTestsDocsAndStylesheets(): void
    {
        $result = $this->resolver->resolveUrlsFromChangedFiles([
            'tests/Unit/RedirectLoaderTest.php',
            '.agents/memory/activeContext.md',
            'resources/css/input.css',
            '.github/workflows/deploy.yml',
        ]);

        $this->assertFalse($result['needsFullSitemap']);
        $this->assertSame([], $result['urls']);
    }
}
