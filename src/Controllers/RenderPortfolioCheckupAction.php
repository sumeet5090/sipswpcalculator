<?php

declare(strict_types=1);

namespace Controllers;

use Core\Http\Request;
use Core\Http\Response;
use Core\MetaManager;
use Core\SchemaHelper;
use Core\ViewRenderer;

/**
 * RenderPortfolioCheckupAction
 * Serves the free 4-tool browser-only Portfolio & Fee Checkup workspace (/portfolio-checkup).
 */
class RenderPortfolioCheckupAction
{
    private SchemaHelper $schemaHelper;
    private ViewRenderer $viewRenderer;
    private MetaManager $metaManager;

    public function __construct(
        SchemaHelper $schemaHelper,
        ViewRenderer $viewRenderer,
        MetaManager $metaManager
    ) {
        $this->schemaHelper = $schemaHelper;
        $this->viewRenderer = $viewRenderer;
        $this->metaManager = $metaManager;
    }

    public function __invoke(?Request $request = null): Response
    {
        $pageConfig = $this->metaManager->getMeta('portfolio_checkup');
        $canonical = (string) ($pageConfig['canonical'] ?? 'https://sipswpcalculator.com/portfolio-checkup');
        $pageConfig['canonical'] = $canonical;
        $description = (string) ($pageConfig['meta_desc'] ?? '');

        $breadcrumbs = $this->schemaHelper->getBreadcrumbs([
            'Home' => '/',
            'Portfolio & Fee Checkup' => '/portfolio-checkup',
        ]);

        $webPageSchema = $this->schemaHelper->getWebPage(
            (string) ($pageConfig['title'] ?? 'Portfolio & Fee Checkup'),
            $description,
            $canonical
        );

        $softwareSchema = $this->schemaHelper->getSoftwareApplication(
            'Portfolio & Fee Checkup Studio — Offline CAS PDF & Tax Excel Analyzer',
            $description,
            $canonical,
            'FinanceApplication',
            [
                'applicationSubCategory' => 'Mutual Fund CAS Parser & Capital Gains Analyzer',
                'availableOnDevice' => ['Desktop', 'Mobile', 'Tablet'],
                'audience' => [
                    '@type' => 'Audience',
                    'audienceType' => 'Indian Mutual Fund Investors, Chartered Accountants, SEBI RIAs, AMFI MFDs',
                ],
                'featureList' => [
                    '100% offline CAMS & KFintech CAS PDF decryption in local browser RAM',
                    'Multi-PAN Family Household CAS merge (Self, Spouse, Parent, HUF)',
                    'Oldest-Shares-First (FIFO) Section 198 / 112A March 31 tax-harvest Excel export',
                    '3-Year Market Crash Safety Plan & Bank FD vs Equity SWP post-tax comparison',
                    'White-label client Checkup Brief PDF with saved SEBI INA / AMFI ARN branding',
                ],
            ]
        );

        $howToSchema = $this->schemaHelper->getHowTo(
            'How to Run a Private CAS PDF & Tax-Harvest Checkup Offline',
            'Analyze CAMS/KFintech mutual fund statements, Regular-plan fees, and ₹1.25L yearly tax-free limits inside your browser.',
            [
                [
                    'name' => 'Load CAMS or KFintech CAS PDF Locally',
                    'text' => 'Select Self, Spouse, Parent, or HUF and open your CAS PDF or CSV in browser RAM. Optionally turn Wi-Fi off after loading.',
                    'url' => $canonical . '#cas',
                ],
                [
                    'name' => 'Export Multi-PAN March 31 Tax-Harvest Excel Pack',
                    'text' => 'Review Oldest-Shares-First (FIFO) lots eligible under ₹1,25,000/yr per PAN holder and download the 6-sheet Excel workbook.',
                    'url' => $canonical . '#tax',
                ],
                [
                    'name' => 'Stress-Test Crash Cushion & Generate Client Brief PDF',
                    'text' => 'Verify your 3-Year Cash Cushion, compare Bank FD vs Equity SWP post-tax returns, and print or download your branded client PDF.',
                    'url' => $canonical . '#advisor',
                ],
            ]
        );

        $faqSchema = $this->schemaHelper->getFAQ([
            'Is my mutual fund CAS PDF uploaded to any server?' => 'No. Your CAMS or KFintech statement is read completely inside your own browser tab using client-side JavaScript. Zero files, PANs, or rupee balances leave your device—even with Wi-Fi disconnected.',
            'How is the yearly tax-free profit limit calculated?' => 'Long-term equity mutual fund gains held over 12 months receive an annual tax-free exemption up to ₹1,25,000 per financial year per PAN holder, with excess gains modeled at 12.5% plus 4% cess (13.0% effective) under Section 198 of the Income-tax Act, 2025 (formerly Section 112A).',
            'What is a 3-Year Cash Cushion in retirement withdrawal planning?' => 'Keeping 36 months of upcoming living withdrawals in safe liquid or arbitrage funds helps prevent selling equity mutual funds at a loss during market crashes.',
            'Can CAs and SEBI RIAs merge multiple family PAN CAS statements cleanly?' => 'Yes. Enable Multi-PAN Household merge to combine Self, Spouse, Parent, and HUF statements. Checkup Studio tracks each member separately in Excel and assigns each holder their own ₹1,25,000 annual equity LTCG limit.',
        ]);

        return Response::html($this->viewRenderer->render('pages/portfolio-checkup', [
            'breadcrumbs' => $breadcrumbs,
            'webpage_schema' => $webPageSchema,
            'software_schema' => $softwareSchema,
            'howto_schema' => $howToSchema,
            'faq_schema' => $faqSchema,
            'page_config' => $pageConfig,
            'active_page' => 'portfolio_checkup',
        ], $request));
    }
}
