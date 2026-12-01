<?php

declare(strict_types=1);

namespace Core;

/**
 * MetaManager
 * Encapsulates SEO page metadata generation and metadata mapping.
 */
class MetaManager
{
    private SiteConfig $siteConfig;
    /** @var array<string, array<string, mixed>>|null */
    private ?array $pageMap = null;
    private string $metaPagesPath;

    public function __construct(
        SiteConfig $siteConfig,
        ?string $metaPagesPath = null
    ) {
        $this->siteConfig = $siteConfig;
        $this->metaPagesPath = $metaPagesPath ?? 'content/meta_pages.json';
    }

    /**
     * @return array<string, array<string, mixed>>
     */
    private function loadPageMap(): array
    {
        if ($this->pageMap !== null) {
            return $this->pageMap;
        }

        $fullPath = (str_starts_with($this->metaPagesPath, '/') || (DIRECTORY_SEPARATOR === '\\' && str_contains($this->metaPagesPath, ':')))
            ? $this->metaPagesPath
            : __DIR__ . '/../../' . ltrim($this->metaPagesPath, '/');

        if (!file_exists($fullPath)) {
            throw new \Core\Exceptions\ConfigurationException("Metadata pages configuration missing at: {$fullPath}");
        }

        $rawJson = file_get_contents($fullPath);
        if ($rawJson === false) {
            throw new \Core\Exceptions\ConfigurationException("Failed to read metadata pages configuration at: {$fullPath}");
        }

        $decoded = json_decode($rawJson, true);
        if (json_last_error() !== JSON_ERROR_NONE || !is_array($decoded)) {
            throw new \Core\Exceptions\ConfigurationException("Failed to parse metadata pages configuration: " . json_last_error_msg());
        }

        /** @var array<string, array<string, mixed>> $decoded */
        $this->pageMap = $decoded;
        return $this->pageMap;
    }

    /**
     * Retrieve pre-configured page metadata by key.
     *
     * @return array<string, mixed>
     */
    public function getMeta(string $pageKey): array
    {
        $pageMap = $this->loadPageMap();

        $key = trim($pageKey, '/');
        if ($key === '') {
            $key = 'home';
        }

        if (isset($pageMap[$key])) {
            $meta = $pageMap[$key];
            if (!isset($meta['canonical'])) {
                $path = $key === 'home' ? '/' : '/' . str_replace('_', '-', $key);
                $meta['canonical'] = $this->siteConfig->getUrl($path);
            }
            return $meta;
        }

        if (isset($pageMap[$pageKey])) {
            $meta = $pageMap[$pageKey];
            if (!isset($meta['canonical'])) {
                $cleanKey = trim($pageKey, '/');
                $path = $cleanKey === 'home' ? '/' : '/' . str_replace('_', '-', $cleanKey);
                $meta['canonical'] = $this->siteConfig->getUrl($path);
            }
            return $meta;
        }

        $fallbackTitle = ucfirst(str_replace(['-', '_'], ' ', $key));
        return $this->setDynamicMeta($fallbackTitle, '', $this->siteConfig->getUrl('/' . $key));
    }

    /**
     * Build SEO metadata array from a markdown content metadata array.
     *
     * @param array<string, mixed> $metadata
     * @return array<string, mixed>
     */
    public function buildFromMetadata(array $metadata, string $urlPath): array
    {
        if (!str_starts_with($urlPath, '/')) {
            throw new \InvalidArgumentException("URL path must start with a slash: {$urlPath}");
        }

        $title = $metadata['title'] ?? ucfirst(str_replace('-', ' ', basename($urlPath)));
        $desc = $metadata['meta_desc'] ?? $metadata['subtitle'] ?? '';
        $canonical = $metadata['canonical'] ?? $this->siteConfig->getUrl($urlPath);
        $ogImage = $metadata['og_image'] ?? $this->siteConfig->getUrl('/assets/og-image-main.jpg');
        if (is_string($ogImage) && !str_starts_with($ogImage, 'http')) {
            $ogImage = $this->siteConfig->getUrl($ogImage);
        }

        return [
            'title'       => $title,
            'h1'          => $metadata['h1'] ?? null,
            'schema_name' => $metadata['schema_name'] ?? null,
            'updated_at'  => $metadata['updated_at'] ?? null,
            'meta_desc'   => $desc,
            'keywords'    => $metadata['keywords'] ?? '',
            'canonical'   => $canonical,
            'og_title'    => $title,
            'og_desc'     => $desc,
            'og_image'    => $ogImage,
        ];
    }

    /**
     * Construct dynamic page metadata array.
     *
     * @return array<string, mixed>
     */
    public function setDynamicMeta(string $title, string $desc, ?string $canonical = null): array
    {
        return [
            'title' => $title,
            'meta_desc' => $desc,
            'keywords' => '',
            'canonical' => $canonical ?? $this->siteConfig->getUrl('/'),
            'og_title' => $title,
            'og_desc' => $desc,
        ];
    }
}
