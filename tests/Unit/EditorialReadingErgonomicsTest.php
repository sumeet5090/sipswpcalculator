<?php

declare(strict_types=1);

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;

/**
 * EditorialReadingErgonomicsTest
 *
 * Validates the editorial reading experience, touch ergonomics,
 * responsive mobile navigation, dynamic INR amount hydration,
 * and Table of Contents bottom sheet infrastructure.
 */
final class EditorialReadingErgonomicsTest extends TestCase
{
    private string $genericPostTemplate;
    private string $markdownGuide;
    private string $scriptCode;
    private string $tocCode;

    protected function setUp(): void
    {
        parent::setUp();
        $this->genericPostTemplate = (string) file_get_contents(
            __DIR__ . '/../../src/Views/layouts/generic-post.twig'
        );
        $this->markdownGuide = (string) file_get_contents(
            __DIR__ . '/../../content/blog/growth/sip-for-beginners.md'
        );
        $this->scriptCode = (string) file_get_contents(
            __DIR__ . '/../../resources/js/script.ts'
        );
        $this->tocCode = (string) file_get_contents(
            __DIR__ . '/../../assets/js/toc.ts'
        );
    }

    public function testGenericPostTemplateIncludesReadingDockAndToc(): void
    {
        $this->assertStringContainsString('id="reading-progress-bar"', $this->genericPostTemplate);
        $this->assertStringContainsString('id="reading-progress-container"', $this->genericPostTemplate);
        $this->assertStringContainsString('id="toc-list"', $this->genericPostTemplate);
        $this->assertStringContainsString('id="mobile-reading-dock"', $this->genericPostTemplate);
        $this->assertStringContainsString('id="open-mobile-toc-btn"', $this->genericPostTemplate);
        $this->assertStringContainsString('id="mobile-toc-sheet"', $this->genericPostTemplate);
        $this->assertStringContainsString('id="mobile-toc-list"', $this->genericPostTemplate);
        $this->assertStringContainsString('id="mobile-reading-share-btn"', $this->genericPostTemplate);
        $this->assertStringContainsString('modal-drag-handle', $this->genericPostTemplate);
        $this->assertStringContainsString('Back to {{ cat_name }}', $this->genericPostTemplate);
        $this->assertStringContainsString('max-h-[calc(100vh-6.5rem)]', $this->genericPostTemplate);
        $this->assertStringContainsString('custom-scrollbar', $this->genericPostTemplate);
    }

    public function testMarkdownTableErgonomicsAndStickyColumns(): void
    {
        $this->assertStringContainsString('table-sticky-col-0', $this->markdownGuide);
        $this->assertStringContainsString('table-scroll-mask-end', $this->markdownGuide);
        $this->assertGreaterThanOrEqual(3, substr_count($this->markdownGuide, 'table-scroll-mask-end'));
    }

    public function testDynamicAmountsHaveDefaultSSRFormattedValues(): void
    {
        // Ensure no empty dynamic-amount spans exist
        $this->assertDoesNotMatchString('/<span class="dynamic-amount"[^>]*><\/span>/', $this->markdownGuide);

        // Verify key milestones are present with Indian Rupee symbol
        $this->assertStringContainsString('data-amount-inr="500">₹500</span>', $this->markdownGuide);
        $this->assertStringContainsString('data-amount-inr="1765000">₹17,65,000</span>', $this->markdownGuide);
        $this->assertStringContainsString('data-amount-inr="500000">₹5,00,000</span>', $this->markdownGuide);
        $this->assertStringContainsString('data-amount-inr="1000000">₹10,00,000</span>', $this->markdownGuide);
        $this->assertStringContainsString('data-amount-inr="10000">₹10,000</span>', $this->markdownGuide);
    }

    public function testClientSideHydrationAndReadingProgressScripts(): void
    {
        $this->assertStringContainsString('hydrateDynamicAmounts', $this->scriptCode);
        $this->assertStringContainsString('initReadingProgress', $this->scriptCode);
        $this->assertStringContainsString('reading-progress-bar', $this->scriptCode);
        $this->assertStringContainsString('mobile-reading-share-btn', $this->scriptCode);
        $this->assertStringContainsString('WebHapticEngine.triggerTick', $this->scriptCode);
    }

    public function testTocClientModuleSupportsMobileAndDesktop(): void
    {
        $this->assertStringContainsString('toc-list', $this->tocCode);
        $this->assertStringContainsString('mobile-toc-list', $this->tocCode);
        $this->assertStringContainsString('mobile-toc-sheet', $this->tocCode);
        $this->assertStringContainsString('open-mobile-toc-btn', $this->tocCode);
        $this->assertStringContainsString('close-mobile-toc-btn', $this->tocCode);
        $this->assertStringContainsString('WebHapticEngine.triggerTick', $this->tocCode);
        $this->assertStringContainsString('IntersectionObserver', $this->tocCode);
        $this->assertStringContainsString('activeDesktop.scrollIntoView', $this->tocCode);
    }

    public function testInteractiveWealthSandboxCtaStructure(): void
    {
        $interactiveCta = (string) file_get_contents(
            __DIR__ . '/../../src/Views/components/interactive-cta-banner.twig'
        );

        $this->assertStringContainsString('aria-label="Plan Your SIP and SWP Numbers"', $interactiveCta);
        $this->assertStringContainsString('SEBI / AMFI Formula Certified', $interactiveCta);
        $this->assertStringNotContainsString('100% Client-Side Privacy', $interactiveCta);
        $this->assertStringNotContainsString('Real-Time Instant Math', $interactiveCta);
        $this->assertStringContainsString('Simulate My Compounding Goals', $interactiveCta);
        $this->assertStringContainsString('Simulate My Retirement Drawdown', $interactiveCta);
        $this->assertStringContainsString('Launch Head-to-Head Comparison', $interactiveCta);
        $this->assertStringContainsString('shadow-card hover:shadow-card-hover', $interactiveCta);
    }

    public function testBlogPostBottomHierarchyOrder(): void
    {
        $genericPostLayout = (string) file_get_contents(
            __DIR__ . '/../../src/Views/layouts/generic-post.twig'
        );

        $authorBylineLinkPos = strpos($genericPostLayout, '<a href="/about" class="group flex items-center gap-3');
        $entryContentPos = strpos($genericPostLayout, 'class="entry-content');
        $ctaPos = strpos($genericPostLayout, "components/interactive-cta-banner.twig");
        $relatedPos = strpos($genericPostLayout, "components/related-resources.twig");

        $this->assertNotFalse($authorBylineLinkPos, 'Author byline in header must link directly to /about');
        $this->assertNotFalse($ctaPos, 'interactive-cta-banner.twig must be included in generic-post.twig');
        $this->assertNotFalse($relatedPos, 'related-resources.twig must be included in generic-post.twig');

        // Verify bottom author bio card has been cleaned up to eliminate redundancy
        $this->assertStringNotContainsString(
            'About the Author: Sumeet Boga',
            $genericPostLayout,
            'Redundant bottom author bio card should not exist in generic-post.twig'
        );

        // Verify streamlined flow: Entry Content -> Interactive CTA -> Related Resources
        $this->assertTrue(
            $entryContentPos < $ctaPos,
            'Article body must appear before the Interactive Wealth Sandbox CTA'
        );
        $this->assertTrue(
            $ctaPos < $relatedPos,
            'Interactive Wealth Sandbox CTA must appear directly before Related Resources'
        );
    }

    public function testContextAwareSmartPrefillCtaUrls(): void
    {
        $interactiveCta = (string) file_get_contents(
            __DIR__ . '/../../src/Views/components/interactive-cta-banner.twig'
        );

        $this->assertStringContainsString('target_cta_href', $interactiveCta);
        $this->assertStringContainsString('/sip-step-up-calculator?sip=10000&years=15&rate=12&stepup=10', $interactiveCta);
        $this->assertStringContainsString('/swp-calculator?corpus=10000000&swp_withdrawal=50000&swp_years=30&swp_rate=8&swp_stepup=5', $interactiveCta);
        $this->assertStringContainsString('/sip-calculator?sip=10000&years=10&rate=12', $interactiveCta);
        $this->assertStringNotContainsString('utm_source=', $interactiveCta);
        $this->assertStringContainsString('href="{{ target_cta_href }}"', $interactiveCta);

        $genericPostLayout = (string) file_get_contents(
            __DIR__ . '/../../src/Views/layouts/generic-post.twig'
        );

        $this->assertStringContainsString('post_cta_url', $genericPostLayout);
        $this->assertStringContainsString('post_dock_cta_url', $genericPostLayout);
        $this->assertStringNotContainsString('utm_source=', $genericPostLayout);
        $this->assertStringContainsString('href="{{ post_dock_cta_url }}"', $genericPostLayout);
        $this->assertStringContainsString('cta_url: post_cta_url', $genericPostLayout);
    }

    public function testCategoryNavigationAndInArticleShareConnect(): void
    {
        $genericPostLayout = (string) file_get_contents(
            __DIR__ . '/../../src/Views/layouts/generic-post.twig'
        );

        // Verify Unified Sidebar Container is scrollable
        $this->assertStringContainsString('max-h-[calc(100vh-6.5rem)]', $genericPostLayout);
        $this->assertStringContainsString('overflow-y-auto overscroll-contain pr-2 custom-scrollbar', $genericPostLayout);

        // Verify In-Article Share & Connect strip exists
        $this->assertStringContainsString('aria-label="Share Article & Connect"', $genericPostLayout);
        $this->assertStringContainsString('Share This Analysis &amp; Connect', $genericPostLayout);
        $this->assertStringContainsString('linkedin.com/sharing/share-offsite', $genericPostLayout);
        $this->assertStringContainsString('twitter.com/intent/tweet', $genericPostLayout);
    }

    private function assertDoesNotMatchString(string $pattern, string $string): void
    {
        $this->assertSame(
            0,
            preg_match($pattern, $string),
            "Failed asserting that string does not match regex {$pattern}"
        );
    }
}
