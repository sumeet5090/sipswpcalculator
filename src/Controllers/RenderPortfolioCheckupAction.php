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

        $breadcrumbs = $this->schemaHelper->getBreadcrumbs([
            'Home' => '/',
            'Portfolio & Fee Checkup' => '/portfolio-checkup',
        ]);

        $faqSchema = $this->schemaHelper->getFAQ([
            'Is my mutual fund CAS PDF uploaded to any server?' => 'No. Your CAMS or KFintech statement is read completely inside your own browser tab using client-side JavaScript. Zero files, PANs, or rupee balances leave your device.',
            'How is the yearly tax-free profit limit calculated?' => 'Long-term equity mutual fund gains held over 12 months receive an annual tax-free exemption up to ₹1,25,000 per financial year, with gains above ₹1.25 lakh modeled at 12.5% plus 4% cess (13.0% effective) under Section 198 of the Income-tax Act, 2025 (formerly Section 112A).',
            'What is a 3-Year Cash Cushion in retirement withdrawal planning?' => 'Keeping 36 months of upcoming living withdrawals in safe liquid or arbitrage funds helps prevent selling equity mutual funds at a loss during market crashes.',
        ]);

        return Response::html($this->viewRenderer->render('pages/portfolio-checkup', [
            'breadcrumbs' => $breadcrumbs,
            'faq_schema' => $faqSchema,
            'page_config' => $pageConfig,
            'active_page' => 'portfolio_checkup',
        ]));
    }
}
