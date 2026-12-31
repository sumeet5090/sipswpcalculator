<?php

declare(strict_types=1);

namespace Core;

class SchemaHelper
{
    public const JSON_FLAGS = JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_SLASHES;

    private SiteConfig $siteConfig;
    private string $authorName;
    private string $organizationName;

    public function __construct(
        SiteConfig $siteConfig,
        string $authorName,
        string $organizationName
    ) {
        $this->siteConfig = $siteConfig;
        $this->authorName = $authorName;
        $this->organizationName = $organizationName;
    }

    /**
     * Generates BreadcrumbList Schema.org JSON-LD.
     *
     * @param array<string, string> $items
     */
    public function getBreadcrumbs(array $items): string
    {
        $itemListElement = [];
        $position = 1;
        foreach ($items as $name => $item) {
            $itemListElement[] = [
                "@type" => "ListItem",
                "position" => $position++,
                "name" => $name,
                "item" => $this->siteConfig->getUrl($item),
            ];
        }

        return json_encode([
            "@context" => "https://schema.org",
            "@type" => "BreadcrumbList",
            "itemListElement" => $itemListElement,
        ], self::JSON_FLAGS | JSON_THROW_ON_ERROR);
    }

    /**
     * Generates FAQPage Schema.org JSON-LD.
     *
     * @param array<string, string> $faqs
     */
    public function getFAQ(array $faqs): string
    {
        $mainEntity = [];
        foreach ($faqs as $question => $answer) {
            $mainEntity[] = [
                "@type" => "Question",
                "name" => $question,
                "acceptedAnswer" => [
                    "@type" => "Answer",
                    "text" => $answer,
                ],
            ];
        }

        return json_encode([
            "@context" => "https://schema.org",
            "@type" => "FAQPage",
            "mainEntity" => $mainEntity,
        ], self::JSON_FLAGS | JSON_THROW_ON_ERROR);
    }

    /**
     * Generates Article Schema.org JSON-LD.
     */
    public function getArticle(string $headline, string $description, string $url, string $imageUrl, string $datePublished, string $dateModified): string
    {
        return json_encode([
            "@context" => "https://schema.org",
            "@type" => "Article",
            "mainEntityOfPage" => [
                "@type" => "WebPage",
                "@id" => $url,
            ],
            "headline" => $headline,
            "description" => $description,
            "image" => $imageUrl,
            "author" => [
                "@type" => "Person",
                "name" => $this->authorName,
                "url" => $this->siteConfig->getUrl('/about'),
                "sameAs" => [
                    "https://www.linkedin.com/in/sumeet-boga/",
                    "https://github.com/sumeet5090"
                ],
                "jobTitle" => "Software Engineer & Financial Systems Architect"
            ],
            "publisher" => [
                "@type" => "Organization",
                "name" => $this->organizationName,
                "url" => $this->siteConfig->getUrl('/'),
                "logo" => [
                    "@type" => "ImageObject",
                    "url" => $this->siteConfig->getUrl('/assets/logo-512.png'),
                    "width" => 512,
                    "height" => 512
                ],
                "sameAs" => [
                    "https://www.linkedin.com/in/sumeet-boga/"
                ]
            ],
            "datePublished" => $datePublished,
            "dateModified" => $dateModified,
        ], self::JSON_FLAGS | JSON_THROW_ON_ERROR);
    }

    /**
     * Generates WebPage Schema.org JSON-LD.
     */
    public function getWebPage(string $title, string $description, string $url): string
    {
        return json_encode([
            "@context" => "https://schema.org",
            "@type" => "WebPage",
            "name" => $title,
            "description" => $description,
            "url" => $url,
            "speakable" => [
                "@type" => "SpeakableSpecification",
                "cssSelector" => ["h1", ".markdown-content p:first-of-type"]
            ]
        ], self::JSON_FLAGS | JSON_THROW_ON_ERROR);
    }

    /**
     * Generates SoftwareApplication Schema.org JSON-LD for calculators and financial apps.
     *
     * @param array<string, mixed> $extra Optional Schema.org properties (featureList, audience, inLanguage, etc.)
     */
    public function getSoftwareApplication(
        string $name,
        string $description,
        string $url,
        string $category = "FinanceApplication",
        array $extra = []
    ): string {
        $schema = array_merge([
            "@context" => "https://schema.org",
            "@type" => "SoftwareApplication",
            "name" => $name,
            "description" => $description,
            "url" => $url,
            "applicationCategory" => $category,
            "operatingSystem" => "Web",
            "isAccessibleForFree" => true,
            "inLanguage" => "en-IN",
            "offers" => [
                "@type" => "Offer",
                "price" => "0",
                "priceCurrency" => "INR",
                "availability" => "https://schema.org/InStock"
            ]
        ], $extra);

        return json_encode($schema, self::JSON_FLAGS | JSON_THROW_ON_ERROR);
    }

    /**
     * Generates HowTo Schema.org JSON-LD.
     *
     * @param array<int, array{name: string, text: string, url?: string}> $steps
     */
    public function getHowTo(string $name, string $description, array $steps): string
    {
        $howToSteps = [];
        foreach ($steps as $index => $step) {
            $item = [
                "@type" => "HowToStep",
                "position" => $index + 1,
                "name" => $step['name'],
                "text" => $step['text'],
            ];
            if (isset($step['url'])) {
                $item["url"] = $step['url'];
            }
            $howToSteps[] = $item;
        }

        return json_encode([
            "@context" => "https://schema.org",
            "@type" => "HowTo",
            "name" => $name,
            "description" => $description,
            "totalTime" => "PT3M",
            "step" => $howToSteps,
        ], self::JSON_FLAGS | JSON_THROW_ON_ERROR);
    }

    /**
     * Generates CollectionPage Schema.org JSON-LD with an embedded ItemList.
     *
     * @param array<int, array<string, mixed>> $posts
     */
    public function getCollectionPage(
        string $name,
        string $description,
        string $path,
        array $posts
    ): string {
        $listItems = [];
        $position = 1;
        foreach ($posts as $post) {
            $href = (string) ($post['href'] ?? '');
            $title = (string) ($post['title'] ?? '');
            if ($href === '' || $title === '') {
                continue;
            }
            $listItems[] = [
                "@type" => "ListItem",
                "position" => $position++,
                "name" => $title,
                "url" => $this->siteConfig->getUrl($href),
            ];
        }

        return json_encode([
            "@context" => "https://schema.org",
            "@type" => "CollectionPage",
            "name" => $name,
            "description" => $description,
            "url" => $this->siteConfig->getUrl($path),
            "inLanguage" => "en-IN",
            "isPartOf" => ["@id" => rtrim($this->siteConfig->getUrl('/'), '/') . '/#website'],
            "mainEntity" => [
                "@type" => "ItemList",
                "numberOfItems" => count($listItems),
                "itemListElement" => $listItems,
            ],
        ], self::JSON_FLAGS | JSON_THROW_ON_ERROR);
    }
}
