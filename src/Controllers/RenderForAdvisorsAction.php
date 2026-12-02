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
 * Serves the dedicated /for-advisors hub for SEBI RIAs, Chartered Accountants, and MFDs.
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
                    'DPDP-safe CAMS/KFintech/MFCentral CAS PDF to 6-sheet Excel converter',
                    'Multi-PAN household merge (Self, Spouse, Parent, HUF) with separate ₹1.25L exemptions',
                    'Section 198 Income-tax Act, 2025 (formerly Section 112A) FIFO March 31 / April 1 tax sheet',
                    'Bank FD (10/20/30% slab + 4% cess) vs Equity SWP post-tax longevity comparator',
                    'Branded PDF proposal header & website calculator embed saved on your device',
                ],
            ]
        );

        $howToSchema = $this->schemaHelper->getHowTo(
            'How SEBI RIAs & CAs Run Client Reviews Without File Uploads',
            'Prepare a branded client CAS audit, March 31 tax-harvest Excel pack, and FD vs SWP brief in under 3 minutes.',
            [
                [
                    'name' => 'Save Practice Letterhead & Registration Once',
                    'text' => 'Enter your Name, Firm, SEBI INA / AMFI ARN number, and logo inside Portfolio Check-up — saved only on your device.',
                    'url' => 'https://sipswpcalculator.com/portfolio-checkup#advisor',
                ],
                [
                    'name' => 'Merge Family CAS PDFs Privately',
                    'text' => 'Open Self, Spouse, Parent, or HUF CAMS/KFintech CAS PDFs directly on your device — your statement is never uploaded or saved (even works with Wi-Fi off).',
                    'url' => 'https://sipswpcalculator.com/portfolio-checkup#cas',
                ],
                [
                    'name' => 'Export CA Excel Pack & Print Client Brief PDF',
                    'text' => 'Download the 6-sheet .xlsx workbook containing Oldest-Shares-First lots and FD vs SWP schedules, and print a branded 1-page client brief.',
                    'url' => 'https://sipswpcalculator.com/portfolio-checkup#tax',
                ],
            ]
        );

        $faqSchema = $this->schemaHelper->getFAQ([
            'Can SEBI RIAs and CAs analyse client CAS PDFs without uploading client data under DPDP Act 2023?' => 'Yes. Your statement stays on your device and is never uploaded or saved (even works with Wi-Fi off).',
            'How does Multi-PAN Household Tax Harvesting work for March 31 filings?' => 'Inside Portfolio Check-up, CAs and advisors can merge statements tagged as Self, Spouse, Parent, and HUF. Each distinct PAN holder receives their own ₹1,25,000 annual equity tax-free LTCG exemption under Section 198 of the Income-tax Act, 2025 (formerly Section 112A), exported cleanly into one multi-sheet Excel workbook.',
            'Does the workbook track Oldest Shares First (FIFO), exit loads, and 13.0% effective LTCG tax?' => 'Yes. Sheet 3 and Sheet 4 apply First-In, First-Out unit queues across purchases and redemptions, flag equity lots held under 380 days for exit-load review, allow March 31 + April 1 two-FY splits up to ₹2,50,000 per PAN, and calculate 12.5% plus 4% Health & Education Cess (13.0% total).',
            'How does Bank FD vs. Equity SWP compare for 30% slab retiree clients?' => 'The comparator inside Retirement Safety & Comparison taxes Bank FD interest every year at your selected income slab (10%, 20%, or 30% plus 4% cess) while factoring Equity SWP withdrawals on proportional capital gains above ₹1,25,000/yr at 13.0%, highlighting total tax saved and ending corpus difference.',
            'How does the Practice Branding Profile stay saved across PDFs and calculator embeds?' => 'Your Advisor Name, Firm Name, SEBI RIA INA or AMFI ARN number, contact line, and practice logo are saved on your own device and automatically pre-fill Check-up Brief printouts and downloadable SWP Proposal PDFs.',
            'Are these CAS Excel, tax harvesting, and website embed tools free for CAs and SEBI RIAs?' => 'Yes. All Portfolio Check-up tools, 6-sheet CA Excel exports, branded client PDFs, and responsive WordPress/Webflow calculator iframes are currently free with zero account registration.',
        ]);

        return Response::html($this->viewRenderer->render('pages/for-advisors', [
            'breadcrumbs' => $breadcrumbs,
            'webpage_schema' => $webPageSchema,
            'software_schema' => $softwareSchema,
            'howto_schema' => $howToSchema,
            'faq_schema' => $faqSchema,
            'page_config' => $pageConfig,
            'active_page' => 'for_advisors',
        ], $request));
    }
}
