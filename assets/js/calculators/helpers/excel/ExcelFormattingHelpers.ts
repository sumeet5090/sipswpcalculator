import type ExcelJS from 'exceljs';
import {
    EXCEL_COLORS,
    EXCEL_FONT_NAME,
    type ExcelAssumptionItem,
    type ExcelCellValue,
    type ExcelTableColumn,
    type ExcelThemePalette,
} from './ExcelTheme.ts';

export function borderBox(
    color = EXCEL_COLORS.slate200,
    style: ExcelJS.BorderStyle = 'thin'
): Partial<ExcelJS.Borders> {
    return {
        top: { style, color: { argb: color } },
        bottom: { style, color: { argb: color } },
        left: { style, color: { argb: color } },
        right: { style, color: { argb: color } },
    };
}

export function applyValueAndFormat(
    cell: ExcelJS.Cell,
    val: ExcelCellValue,
    numFmt?: string
): void {
    if (val === null || val === undefined) {
        cell.value = '';
        return;
    }
    if (typeof val === 'object' && 'formula' in val) {
        cell.value = { formula: val.formula, result: val.result };
        if (numFmt) cell.numFmt = numFmt;
        return;
    }
    cell.value = val;
    if (typeof val === 'number' && numFmt) {
        cell.numFmt = numFmt;
    }
}

export function autoFitTableColumns(
    ws: ExcelJS.Worksheet,
    columns: ExcelTableColumn[],
    rows: ExcelCellValue[][]
): void {
    columns.forEach((colDef, idx) => {
        if (colDef.width) {
            ws.getColumn(idx + 1).width = colDef.width;
            return;
        }
        let maxLen = colDef.header.length;
        rows.forEach((r) => {
            const val = r[idx];
            if (typeof val === 'number') {
                const formattedLen = Math.round(val).toLocaleString('en-IN').length + 4;
                if (formattedLen > maxLen) maxLen = formattedLen;
            } else if (typeof val === 'string') {
                if (val.length > maxLen) maxLen = val.length;
            }
        });
        ws.getColumn(idx + 1).width = Math.min(48, Math.max(12, maxLen + 4));
    });
}

/**
 * Adds a 1-row interactive usage cue explaining shaded editable input cells.
 */
export function addInteractiveGuideBanner(
    ws: ExcelJS.Worksheet,
    message: string,
    colCount: number,
    theme: ExcelThemePalette
): void {
    const row = ws.addRow([]);
    row.height = 20;
    ws.mergeCells(row.number, 1, row.number, colCount);
    const cell = row.getCell(1);
    cell.value = message;
    cell.font = { name: EXCEL_FONT_NAME, size: 9, bold: true, color: { argb: EXCEL_COLORS.inputText } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    for (let c = 1; c <= colCount; c++) {
        const cObj = row.getCell(c);
        cObj.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.inputBg } };
        cObj.border = {
            top: { style: 'thin', color: { argb: EXCEL_COLORS.amber200 } },
            bottom: { style: 'thin', color: { argb: EXCEL_COLORS.amber200 } },
            ...(c === 1 ? { left: { style: 'medium', color: { argb: theme.accent } } } : {}),
            ...(c === colCount ? { right: { style: 'thin', color: { argb: EXCEL_COLORS.amber200 } } } : {}),
        };
    }
    const spacer = ws.addRow([]);
    spacer.height = 8;
}

/**
 * Adds a compact editable assumption strip above a secondary sheet's data table.
 * Returns exact cell addresses (e.g., `B4`, `D4`) mapped in order of `items`.
 */
export function addCompactAssumptionsStrip(
    ws: ExcelJS.Worksheet,
    items: ExcelAssumptionItem[],
    colCount: number
): string[] {
    if (items.length === 0) return [];
    const row = ws.addRow([]);
    row.height = 22;
    const addresses: string[] = [];

    items.forEach((item, idx) => {
        const labelCol = idx * 2 + 1;
        const valCol = idx * 2 + 2;
        if (valCol > colCount) return;

        const cLabel = row.getCell(labelCol);
        cLabel.value = item.label;
        cLabel.font = { name: EXCEL_FONT_NAME, size: 8.5, bold: true, color: { argb: EXCEL_COLORS.slate700 } };
        cLabel.alignment = { vertical: 'middle', horizontal: 'right' };
        cLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.slate50 } };
        cLabel.border = borderBox(EXCEL_COLORS.slate200, 'thin');

        const cVal = row.getCell(valCol);
        applyValueAndFormat(cVal, item.value, item.numFmt);
        cVal.font = {
            name: EXCEL_FONT_NAME,
            size: 9.5,
            bold: true,
            color: { argb: item.editable !== false ? EXCEL_COLORS.inputText : EXCEL_COLORS.slate900 },
        };
        cVal.alignment = { vertical: 'middle', horizontal: 'center' };
        cVal.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: item.editable !== false ? EXCEL_COLORS.inputBg : EXCEL_COLORS.white },
        };
        cVal.border = borderBox(item.editable !== false ? EXCEL_COLORS.inputBorder : EXCEL_COLORS.slate200, 'thin');
        addresses.push(`${colLetter(valCol)}${row.number}`);
    });

    const spacer = ws.addRow([]);
    spacer.height = 6;
    return addresses;
}

/**
 * Applies Excel data bars conditional formatting on a numeric range.
 */
export function addDataBarFormatting(
    ws: ExcelJS.Worksheet,
    ref: string,
    priority = 1,
    colorArgb = 'FF10B981'
): void {
    ws.addConditionalFormatting({
        ref,
        rules: [
            {
                type: 'dataBar',
                priority,
                gradient: true,
                showValue: true,
                cfvo: [{ type: 'min' }, { type: 'max' }],
                color: { argb: colorArgb },
            } as unknown as ExcelJS.ConditionalFormattingRule,
        ],
    });
}

/**
 * Applies an Excel dropdown list validation to a vertical cell range.
 */
export function applyListDropdown(
    ws: ExcelJS.Worksheet,
    colNumber: number,
    startRow: number,
    endRow: number,
    optionsCsv: string,
    promptTitle = 'Status',
    prompt = 'Choose an option'
): void {
    for (let r = startRow; r <= endRow; r++) {
        const cell = ws.getRow(r).getCell(colNumber);
        cell.dataValidation = {
            type: 'list',
            allowBlank: false,
            formulae: [`"${optionsCsv}"`],
            showInputMessage: true,
            promptTitle,
            prompt,
        };
    }
}

/**
 * Converts a 1-based column index into an Excel column letter (e.g., 1 -> A, 10 -> J).
 */
export function colLetter(oneBasedIndex: number): string {
    let n = oneBasedIndex;
    let out = '';
    while (n > 0) {
        const rem = (n - 1) % 26;
        out = String.fromCharCode(65 + rem) + out;
        n = Math.floor((n - 1) / 26);
    }
    return out;
}

/**
 * Triggers a client-side .xlsx file download from an ExcelJS Workbook.
 */
export async function downloadWorkbookBlob(wb: ExcelJS.Workbook, filename: string): Promise<void> {
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}
