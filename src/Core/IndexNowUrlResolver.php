<?php

declare(strict_types=1);

namespace Core;

use Core\Config\CalculatorRegistry;

/**
 * Resolves canonical IndexNow submission URLs from sitemap XML or git-changed paths.
 */
class IndexNowUrlResolver
{
    /**
     * Extract deduplicated canonical URLs matching the allowed host from sitemap XML.
     *
     * @return list<string>
     */
    public function extractUrlsFromSitemapXml(string $xml, string $allowedHost = 'sipswpcalculator.com'): array
    {
        $trimmed = trim($xml);
        if ($trimmed === '') {
            return [];
        }

        $dom = new \DOMDocument();
        $previousErrorSetting = libxml_use_internal_errors(true);
        $loaded = $dom->loadXML($trimmed);
        libxml_clear_errors();
        libxml_use_internal_errors($previousErrorSetting);

        if (!$loaded) {
            return [];
        }

        $locNodes = $dom->getElementsByTagName('loc');
        $urls = [];
        $normalizedHost = strtolower(trim($allowedHost));

        foreach ($locNodes as $node) {
            $parent = $node->parentNode;
            if (!$parent instanceof \DOMElement || $parent->localName !== 'url' || $node->localName !== 'loc') {
                continue;
            }

            $candidate = trim((string) $node->textContent);
            if ($candidate === '' || (!str_starts_with($candidate, 'https://') && !str_starts_with($candidate, 'http://'))) {
                continue;
            }

            $host = parse_url($candidate, PHP_URL_HOST);
            if (!is_string($host) || strtolower($host) !== $normalizedHost) {
                continue;
            }

            $urls[] = $candidate;
        }

        return array_values(array_unique($urls));
    }

    /**
     * Map changed repository file paths to canonical public URLs or signal a full sitemap check.
     *
     * @param list<string> $changedPaths
     * @return array{urls: list<string>, needsFullSitemap: bool}
     */
    public function resolveUrlsFromChangedFiles(array $changedPaths, string $baseUrl = 'https://sipswpcalculator.com'): array
    {
        $base = rtrim($baseUrl, '/');
        $urls = [];
        $needsFullSitemap = false;

        $directPageMap = [
            'src/Views/calculators/home.twig' => '/',
            'src/Views/components/home-hero-header.twig' => '/',
            'src/Views/pages/portfolio-checkup.twig' => '/portfolio-checkup',
            'src/Views/pages/for-advisors.twig' => '/for-advisors',
            'src/Views/pages/about.twig' => '/about',
            'src/Views/pages/faq.twig' => '/faq',
            'src/Views/pages/glossary.twig' => '/glossary',
            'content/glossary.json' => '/glossary',
            'src/Views/pages/resources.twig' => '/resources',
        ];

        $fullSitemapTriggers = [
            'content/meta_pages.json',
            'content/calculator_registry.json',
            'content/faqs.json',
            'src/Core/Config/routes.php',
            'src/Core/DateConstants.php',
        ];

        foreach ($changedPaths as $rawPath) {
            $path = ltrim(str_replace('\\', '/', trim($rawPath)), './');
            if ($path === '') {
                continue;
            }

            if (in_array($path, $fullSitemapTriggers, true)) {
                $needsFullSitemap = true;
                continue;
            }

            if (isset($directPageMap[$path])) {
                $urls[] = $base . $directPageMap[$path];
                continue;
            }

            if (preg_match('#^content/calculators/([a-z0-9-]+)\.md$#', $path, $matches) === 1) {
                $slug = $matches[1];
                if (CalculatorRegistry::isCalculatorRouteSlug($slug)) {
                    $urls[] = "{$base}/{$slug}";
                }
                continue;
            }

            if (preg_match('#^content/blog/([a-z0-9-]+)/([a-z0-9-]+)\.md$#', $path, $matches) === 1) {
                $category = $matches[1];
                $slug = $matches[2];
                $urls[] = "{$base}/resource/{$category}/{$slug}";
            }
        }

        return [
            'urls' => array_values(array_unique($urls)),
            'needsFullSitemap' => $needsFullSitemap,
        ];
    }
}
