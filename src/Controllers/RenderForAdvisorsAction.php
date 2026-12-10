<?php

declare(strict_types=1);

namespace Controllers;

use Core\Http\Request;
use Core\Http\Response;
use Core\MetaManager;
use Core\SchemaHelper;
use Core\ViewRenderer;

/**
 * RenderForAdvisorsAction
 * Serves the dedicated /for-advisors showcase for SEBI RIAs, Chartered Accountants, and MFDs.
 */
class RenderForAdvisorsAction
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
        $pageConfig = $this->metaManager->getMeta('for_advisors');
        $canonical = (string) ($pageConfig['canonical'] ?? 'https://sipswpcalculator.com/for-advisors');
        $pageConfig['canonical'] = $canonical;
        $description = (string) ($pageConfig['meta_desc'] ?? '');

        $breadcrumbs = $this->schemaHelper->getBreadcrumbs([
            'Home' => '/',
            'For Advisors & CAs' => '/for-advisors',
        ]);

        $webPageSchema = $this->schemaHelper->getWebPage(
            (string) ($pageConfig['title'] ?? 'Free SEBI RIA, CA & MFD Tools — CAS to Excel & PDFs'),
            $description,
            $canonical
        );

        $softwareSchema = $this->schemaHelper->getSoftwareApplication(
            'Portfolio Check-up for SEBI RIAs, Chartered Accountants & MFDs',
            $description,
            $canonical,
            'FinanceApplication',
            [
                'applicationSubCategory' => 'Advisory Practice & CAS Tax Harvesting Toolkit',
                'availableOnDevice' => ['Desktop', 'Mobile', 'Tablet'],
                'audience' => [
                    '@type' => 'BusinessAudience',
                    'audienceType' => 'Chartered Accountants (ICAI), SEBI Registered Investment Advisers (RIA), AMFI Mutual Fund Distributors (MFD), Tax Practitioners',
                ],
                'featureList' => [
                    'DPDP-safe CAMS, KFintech & CDSL e-CAS PDF to 6-sheet Excel workbook on your device',
                    'Multi-PAN household merge (Self, Spouse, Parent, HUF) with separate ₹1,25,000 exemptions',
                    'Section 198 of the Income-tax Act, 2025 (formerly Section 112A) FIFO March 31 / April 1 harvest plan',
                    'Bank FD (10/20/30% slab + 4% cess) vs Equity SWP 3-year cash cushion comparison',
                    'White-labelled client brief PDF & responsive calculator embed saved on your device',
                ],
            ]
        );

        $howToSchema = $this->schemaHelper->getHowTo(
            'How SEBI RIAs & CAs Prepare Client Portfolio Reviews Without Uploading Files',
            'Produce a branded client brief PDF, 6-sheet March 31 tax-harvest Excel workbook, and FD vs SWP comparison privately on your laptop.',
            [
                [
                    'name' => 'Save Practice Letterhead & Registration Once',
                    'text' => 'Enter your Firm Name, SEBI RIA (INA) or AMFI ARN number, and logo inside Portfolio Check-up — stored only on your device with no login.',
                    'url' => 'https://sipswpcalculator.com/portfolio-checkup#advisor',
                ],
                [
                    'name' => 'Analyse Client Statements Directly on Your Device',
                    'text' => 'Open CAMS, KFintech, CDSL e-CAS PDFs or Zerodha Coin, Groww, and Angel One exports — your statement stays on your device and is never uploaded or saved (even works with Wi-Fi off).',
                    'url' => 'https://sipswpcalculator.com/portfolio-checkup',
                ],
                [
                    'name' => 'Export 6-Sheet Excel Pack & Branded Client PDF',
                    'text' => 'Download the 6-sheet workbook (Summary, Fund Fee Checkup, Tax-Free Switch Plan, Oldest Shares First Lots, 3-Year Crash Safety Plan, FD vs SWP Post-Tax) and print a branded client brief.',
                    'url' => 'https://sipswpcalculator.com/portfolio-checkup#tax',
                ],
            ]
        );

        $faqs = [
            'Can SEBI RIAs and CAs analyse client CAS PDFs under DPDP Act 2023 without server uploads?' => 'Yes. Your statement stays on your device and is never uploaded or saved (even works with Wi-Fi off). Client holdings, PAN labels, and tax calculations stay strictly inside your browser tab.',
            'How does Multi-PAN Household Tax Harvesting work for FY 2026–27?' => 'Inside Portfolio Check-up, advisors can merge Self, Spouse, Parent, and HUF statements. Each PAN holder receives a separate ₹1,25,000 annual equity tax-free limit under Section 198 of the Income-tax Act, 2025 (formerly Section 112A), exported across the Tax-Free Switch Plan and Oldest Shares First Lots sheets.',
            'Which 6 worksheets are included in the downloaded Excel workbook (.xlsx)?' => 'The exported workbook contains Summary, Fund Fee Checkup, Tax-Free Switch Plan, Oldest Shares First Lots, 3-Year Crash Safety Plan, and FD vs SWP Post-Tax, with formula-linked totals and March 31 + April 1 split options.',
            'How does Bank FD vs. Equity SWP compare for retirees in the 30% slab?' => 'The comparator taxes Bank FD interest annually at the selected slab (10%, 20%, or 30% plus 4% cess) while Equity SWP withdrawals only face 12.5% + 4% cess on the profit portion above ₹1,25,000 per year alongside a 3-year liquid cash buffer.',
            'Is practice white-labelling free without creating an account?' => 'Yes. Firm Name, SEBI RIA (INA) or AMFI ARN registration, contact details, and logo save locally in your browser with no sign-up required for client PDFs or website calculator embeds.',
        ];

        $faqSchema = $this->schemaHelper->getFAQ($faqs);

        return Response::html($this->viewRenderer->render('pages/for-advisors', [
            'breadcrumbs' => $breadcrumbs,
            'webpage_schema' => $webPageSchema,
            'software_schema' => $softwareSchema,
            'howto_schema' => $howToSchema,
            'faq_schema' => $faqSchema,
            'faqs' => $faqs,
            'page_config' => $pageConfig,
            'active_page' => 'for_advisors',
        ], $request));
    }
}
