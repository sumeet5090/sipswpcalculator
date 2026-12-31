<?php

declare(strict_types=1);

namespace Tests\Unit;

use Core\SchemaHelper;
use Core\SiteConfig;
use PHPUnit\Framework\TestCase;

final class SchemaHelperTest extends TestCase
{
    public function testBuildsCollectionPageWithItemList(): void
    {
        $siteConfig = new SiteConfig('https://sipswpcalculator.com');
        $helper = new SchemaHelper($siteConfig, 'Sumeet Boga', 'SIP & SWP Calculator');

        $json = $helper->getCollectionPage(
            'Wealth Growth Resources — SIP & SWP Calculator',
            'How step-up SIPs and regular investing build long-term mutual fund wealth in India.',
            '/resource/growth',
            [
                ['title' => '20-Year Step-Up SIP Plan', 'href' => '/resource/growth/20-year-wealth-blueprint-step-up-sip'],
                ['title' => '', 'href' => '/resource/growth/missing-title'],
                ['title' => 'SIP vs Lumpsum', 'href' => '/resource/comparison/sip-vs-lumpsum'],
            ]
        );

        $decoded = json_decode($json, true);
        $this->assertIsArray($decoded);
        $this->assertSame('CollectionPage', $decoded['@type'] ?? null);
        $this->assertSame('https://sipswpcalculator.com/resource/growth', $decoded['url'] ?? null);
        $this->assertSame('en-IN', $decoded['inLanguage'] ?? null);
        $this->assertSame('https://sipswpcalculator.com/#website', $decoded['isPartOf']['@id'] ?? null);
        $this->assertSame('ItemList', $decoded['mainEntity']['@type'] ?? null);
        $this->assertSame(2, $decoded['mainEntity']['numberOfItems'] ?? null);
        $this->assertSame(1, $decoded['mainEntity']['itemListElement'][0]['position'] ?? null);
        $this->assertSame(2, $decoded['mainEntity']['itemListElement'][1]['position'] ?? null);
        $this->assertSame(
            'https://sipswpcalculator.com/resource/comparison/sip-vs-lumpsum',
            $decoded['mainEntity']['itemListElement'][1]['url'] ?? null
        );
    }
}
