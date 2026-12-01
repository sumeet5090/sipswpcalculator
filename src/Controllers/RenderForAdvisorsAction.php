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

        $breadcrumbs = $this->schemaHelper->getBreadcrumbs([
            'Home' => '/',
            'For Advisors & CAs' => '/for-advisors',
        ]);

        $faqSchema = $this->schemaHelper->getFAQ([
            'Can SEBI RIAs and CAs parse client CAS PDFs without uploading client data?' => 'Yes. Client CAMS and KFintech CAS PDFs are decrypted and parsed strictly in local browser memory using WebAssembly/JavaScript. No PDFs, PAN numbers, or folio values ever leave your device—you can even disconnect Wi-Fi after loading Checkup Studio.',
            'How does Multi-PAN Household Tax Harvesting help before March 31?' => 'Inside Checkup Studio, you can upload or merge statements tagged as Self, Spouse, Parent, and HUF. Each distinct PAN holder receives their own ₹1,25,000 annual equity tax-free limit under Section 198 of the Income-tax Act, 2025 (formerly Section 112A), exported into one CA-ready Excel workbook.',
            'How does the White-Label Practice Profile stay saved across PDFs?' => 'Your Advisor Name, Firm Name, SEBI RIA INA or AMFI ARN registration number, contact line, and practice logo are saved locally in browser localStorage and automatically pre-fill both Checkup Studio print briefs and downloadable calculator proposal PDFs.',
            'Are these advisor tools and website calculator embeds free to use?' => 'Yes. Checkup Studio, Excel exports, branded client PDF proposals, and responsive calculator iframes are currently free with zero sign-up required.',
        ]);

        return Response::html($this->viewRenderer->render('pages/for-advisors', [
            'breadcrumbs' => $breadcrumbs,
            'faq_schema' => $faqSchema,
            'page_config' => $pageConfig,
            'active_page' => 'for_advisors',
        ]));
    }
}
