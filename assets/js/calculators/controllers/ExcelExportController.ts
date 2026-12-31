import { DOMAdapter } from '../../adapters/DOMAdapter.ts';
import { AnalyticsService } from '../AnalyticsLogger.ts';
import { MathEngine } from '../MathEngine.ts';
import type { InvestmentInputs, YearResult } from '../../types';
import { showExportLeadPrompt } from '../helpers/ExportLeadPrompt.ts';

/**
 * ExcelExportController.ts
 * Single Responsibility controller managing client-side native .xlsx workbook generation.
 * Dynamically imports workbook builders and ExcelJS ('exceljs') on user click for zero initial bundle overhead.
 */
export class ExcelExportController {
    private dom: DOMAdapter;
    private analytics: AnalyticsService;
    private getInputs: () => InvestmentInputs;
    private getLatestResults: () => YearResult[];
    private getActiveGoalMode: () => string;
    private getExportPayload?: () => Record<string, string | number | boolean>;

    constructor(
        dom: DOMAdapter,
        analytics: AnalyticsService,
        getInputs: () => InvestmentInputs,
        getLatestResults: () => YearResult[],
        getActiveGoalMode: () => string,
        getExportPayload?: () => Record<string, string | number | boolean>
    ) {
        this.dom = dom;
        this.analytics = analytics;
        this.getInputs = getInputs;
        this.getLatestResults = getLatestResults;
        this.getActiveGoalMode = getActiveGoalMode;
        this.getExportPayload = getExportPayload;
    }

    init(): void {
        const excelBtn = this.dom.getElement<HTMLButtonElement>('downloadExcelBtn');
        if (!excelBtn) return;

        excelBtn.addEventListener('click', async (e: Event) => {
            e.preventDefault();

            const origContent = excelBtn.innerHTML;
            excelBtn.disabled = true;
            excelBtn.classList.add('opacity-75', 'cursor-wait');

            try {
                const inputs = this.getInputs();
                const payload = this.getExportPayload ? this.getExportPayload() : { ...inputs };
                const rawResults = this.getLatestResults();
                const results = rawResults.length > 0 ? rawResults : MathEngine.calculate(inputs);
                const calcType = String(payload.calculator_type ?? 'combo');

                const [
                    { buildCalculatorWorkbook },
                    { downloadWorkbookBlob },
                ] = await Promise.all([
                    import('../helpers/CalculatorExcelBuilder.ts'),
                    import('../helpers/ExcelWorkbookDesigner.ts'),
                ]);

                const wb = await buildCalculatorWorkbook({
                    calcType,
                    inputs,
                    payload,
                    results,
                });

                const safeSlug = calcType.replace(/[^a-z0-9_-]/gi, '_').toUpperCase();
                const filename = `SIPSWP_${safeSlug}_Financial_Model.xlsx`;
                await downloadWorkbookBlob(wb, filename);

                AnalyticsService.trackGa4Event('xlsx_export', {
                    export_source: 'calculator',
                    calculator_type: calcType,
                });
                showExportLeadPrompt({
                    exportType: 'xlsx',
                    calculatorType: calcType,
                    exportSource: 'calculator',
                });
                this.analytics.sendImmediateInsight(inputs, results, this.getActiveGoalMode(), {
                    exit_action: 'excel_download',
                });
            } catch (err) {
                console.error('Excel (.xlsx) export failed:', err);
            } finally {
                excelBtn.disabled = false;
                excelBtn.classList.remove('opacity-75', 'cursor-wait');
                excelBtn.innerHTML = origContent;
            }
        });
    }
}
