import type ExcelJS from 'exceljs';
import type { AdvisorProfile } from '../controllers/PdfExportController.ts';
import { DEFAULT_THEME_COLORS } from '../constants/ThemeTokens.ts';

export type ExcelThemeTone = 'emerald' | 'amber' | 'indigo';

export interface ExcelThemePalette {
    tone: ExcelThemeTone;
    accent: string;
    accentDark: string;
    accentSoft: string;
    accentBorder: string;
    tabColor: string;
}

export interface ExcelKpiCard {
    label: string;
    value: string | number | { formula: string; result?: number };
    numFmt?: string;
    tone?: ExcelThemeTone | 'slate' | 'rose';
    note?: string;
}

export interface ExcelSummaryRow {
    label: string;
    value: string | number | { formula: string; result?: number };
    note?: string;
    numFmt?: string;
    highlight?: 'none' | 'positive' | 'warning' | 'total';
    editable?: boolean;
}

export interface ExcelAssumptionItem {
    label: string;
    value: number | { formula: string; result?: number };
    numFmt: string;
    editable?: boolean;
}

export interface ExcelTableColumn {
    header: string;
    key: string;
    width?: number;
    align?: 'left' | 'center' | 'right';
    numFmt?: string;
}

export type ExcelCellValue = string | number | { formula: string; result?: number } | null;

const ADVISOR_PROFILE_STORAGE_KEY = 'advisor_profile_v1';

const hexToArgb = (hex: string): string => {
    const clean = hex.replace('#', '').trim().toUpperCase();
    return clean.length === 6 ? `FF${clean}` : 'FF059669';
};

export const EXCEL_COLORS = {
    slate900: hexToArgb(DEFAULT_THEME_COLORS.slate['900']),
    slate800: hexToArgb(DEFAULT_THEME_COLORS.slate['800']),
    slate700: hexToArgb(DEFAULT_THEME_COLORS.slate['700']),
    slate600: hexToArgb(DEFAULT_THEME_COLORS.slate['600']),
    slate500: hexToArgb(DEFAULT_THEME_COLORS.slate['500']),
    slate300: hexToArgb(DEFAULT_THEME_COLORS.slate['300']),
    slate200: hexToArgb(DEFAULT_THEME_COLORS.slate['200']),
    slate100: hexToArgb(DEFAULT_THEME_COLORS.slate['100']),
    slate50: hexToArgb(DEFAULT_THEME_COLORS.slate['50']),
    white: 'FFFFFFFF',
    emerald50: hexToArgb(DEFAULT_THEME_COLORS.brand['50']),
    emerald100: hexToArgb(DEFAULT_THEME_COLORS.brand['100']),
    emerald200: hexToArgb(DEFAULT_THEME_COLORS.brand['200']),
    emerald600: hexToArgb(DEFAULT_THEME_COLORS.brand['600']),
    emerald700: hexToArgb(DEFAULT_THEME_COLORS.brand['700']),
    emerald900: hexToArgb(DEFAULT_THEME_COLORS.brand['900']),
    amber50: 'FFFFFBEB',
    amber100: 'FFFEF3C7',
    amber200: 'FFFDE68A',
    amber600: 'FFD97706',
    amber800: 'FF92400E',
    indigo50: hexToArgb(DEFAULT_THEME_COLORS.indigo['50']),
    indigo200: hexToArgb(DEFAULT_THEME_COLORS.indigo['200']),
    indigo600: hexToArgb(DEFAULT_THEME_COLORS.indigo['600']),
    indigo900: hexToArgb(DEFAULT_THEME_COLORS.indigo['900']),
    rose50: 'FFFFF1F2',
    rose200: 'FFFECDD3',
    rose700: 'FFBE123C',
    inputBg: 'FFFEFCE8',
    inputBorder: 'FFD97706',
    inputText: 'FF1E3A8A',
};

export const EXCEL_THEMES: Record<ExcelThemeTone, ExcelThemePalette> = {
    emerald: {
        tone: 'emerald',
        accent: EXCEL_COLORS.emerald600,
        accentDark: EXCEL_COLORS.emerald900,
        accentSoft: EXCEL_COLORS.emerald50,
        accentBorder: EXCEL_COLORS.emerald200,
        tabColor: '059669',
    },
    amber: {
        tone: 'amber',
        accent: EXCEL_COLORS.amber600,
        accentDark: EXCEL_COLORS.amber800,
        accentSoft: EXCEL_COLORS.amber50,
        accentBorder: EXCEL_COLORS.amber200,
        tabColor: 'D97706',
    },
    indigo: {
        tone: 'indigo',
        accent: EXCEL_COLORS.indigo600,
        accentDark: EXCEL_COLORS.indigo900,
        accentSoft: EXCEL_COLORS.indigo50,
        accentBorder: EXCEL_COLORS.indigo200,
        tabColor: '4F46E5',
    },
};

const FONT_NAME = 'Calibri';

/**
 * Resolves mode theme tone aligned with the Dual-Engine + Sovereign palette.
 */
export function resolveExcelTheme(mode: string): ExcelThemePalette {
    const normalized = mode.toLowerCase();
    if (normalized === 'swp' || normalized === 'post_retirement') {
        return EXCEL_THEMES.amber;
    }
    if (
        normalized === 'fd'
        || normalized === 'ppf'
        || normalized === 'epf'
        || normalized === 'nps'
        || normalized === 'tax_harvest'
        || normalized === 'income_tax'
        || normalized === 'compound_interest'
        || normalized === 'cagr'
        || normalized === 'emi'
        || normalized === 'inflation'
    ) {
        return EXCEL_THEMES.indigo;
    }
    return EXCEL_THEMES.emerald;
}

/**
 * Dynamically loads ExcelJS in both Vite browser bundles and Node ESM runtimes.
 */
export async function loadExcelJS(): Promise<typeof ExcelJS> {
    const mod = await import('exceljs');
    const resolved = (mod as unknown as { default?: typeof ExcelJS }).default ?? (mod as unknown as typeof ExcelJS);
    return resolved;
}

/**
 * Safely reads saved white-label practice branding from localStorage.
 */
export function readAdvisorProfile(overrideProfile?: AdvisorProfile | null): AdvisorProfile | null {
    if (overrideProfile) return overrideProfile;
    if (typeof localStorage === 'undefined') return null;

    try {
        const raw = localStorage.getItem(ADVISOR_PROFILE_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as AdvisorProfile;
        if (!parsed || typeof parsed !== 'object') return null;
        const hasAny = Boolean(
            parsed.advisorName?.trim()
            || parsed.advisorFirm?.trim()
            || parsed.advisorRegNo?.trim()
            || parsed.advisorContact?.trim()
            || parsed.logoBase64?.trim()
        );
        return hasAny ? parsed : null;
    } catch {
        return null;
    }
}

export function createBrandedWorkbook(
    ExcelJSRef: typeof ExcelJS,
    title: string,
    subject: string
): ExcelJS.Workbook {
    const wb = new ExcelJSRef.Workbook();
    wb.creator = 'SIP & SWP FinTech Suite (sipswpcalculator.com)';
    wb.lastModifiedBy = 'SIP & SWP FinTech Suite';
    wb.company = 'sipswpcalculator.com';
    wb.title = title;
    wb.subject = subject;
    wb.created = new Date();
    wb.modified = new Date();
    wb.calcProperties.fullCalcOnLoad = true;
    return wb;
}

export function configureWorksheetPrintAndView(
    ws: ExcelJS.Worksheet,
    opts: {
        tabColorHex?: string;
        freezeRow?: number;
        showGridLines?: boolean;
        landscape?: boolean;
    } = {}
): void {
    const {
        tabColorHex,
        freezeRow = 0,
        showGridLines = false,
        landscape = true,
    } = opts;

    if (tabColorHex) {
        ws.properties.tabColor = { argb: `FF${tabColorHex.replace('#', '')}` };
    }

    ws.views = [
        freezeRow > 0
            ? { state: 'frozen', ySplit: freezeRow, showGridLines }
            : { showGridLines },
    ];

    ws.pageSetup = {
        paperSize: 9, // A4
        orientation: landscape ? 'landscape' : 'portrait',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        margins: {
            left: 0.4,
            right: 0.4,
            top: 0.45,
            bottom: 0.45,
            header: 0.2,
            footer: 0.2,
        },
    };
}

function parseImageDataUri(dataUri?: string): { base64: string; extension: 'png' | 'jpeg' } | null {
    if (!dataUri) return null;
    const match = /^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUri.trim());
    if (!match) return null;
    const extRaw = match[1].toLowerCase();
    const extension: 'png' | 'jpeg' = extRaw === 'png' ? 'png' : 'jpeg';
    return { base64: match[2], extension };
}

function borderBox(color = EXCEL_COLORS.slate200, style: ExcelJS.BorderStyle = 'thin'): Partial<ExcelJS.Borders> {
    return {
        top: { style, color: { argb: color } },
        bottom: { style, color: { argb: color } },
        left: { style, color: { argb: color } },
        right: { style, color: { argb: color } },
    };
}

function applyValueAndFormat(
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

/**
 * Adds a full executive brand header block across columns 1..colCount.
 * Supports optional white-label advisor profile & logo synced from advisor_profile_v1.
 */
export function addExecutiveBrandHeader(
    wb: ExcelJS.Workbook,
    ws: ExcelJS.Worksheet,
    opts: {
        title: string;
        subtitle: string;
        metaLine: string;
        colCount: number;
        theme: ExcelThemePalette;
        advisorProfile?: AdvisorProfile | null;
        clientName?: string;
    }
): number {
    const colCount = Math.max(3, opts.colCount);
    const leftEndCol = Math.max(2, colCount - 1);
    const rightCol = colCount;
    const profile = readAdvisorProfile(opts.advisorProfile);

    // Row 1: Top Accent Bar
    const accentRow = ws.addRow([]);
    accentRow.height = 6;
    ws.mergeCells(accentRow.number, 1, accentRow.number, colCount);
    for (let c = 1; c <= colCount; c++) {
        accentRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: opts.theme.accent } };
    }

    // Rows 2-4: Title + Brand Block
    const rTitle = ws.addRow([]);
    const rSub = ws.addRow([]);
    const rMeta = ws.addRow([]);
    rTitle.height = 28;
    rSub.height = 19;
    rMeta.height = 18;

    ws.mergeCells(rTitle.number, 1, rTitle.number, leftEndCol);
    ws.mergeCells(rSub.number, 1, rSub.number, leftEndCol);
    ws.mergeCells(rMeta.number, 1, rMeta.number, leftEndCol);

    const titleCell = rTitle.getCell(1);
    titleCell.value = opts.title;
    titleCell.font = { name: FONT_NAME, size: 16, bold: true, color: { argb: EXCEL_COLORS.slate900 } };
    titleCell.alignment = { vertical: 'bottom', horizontal: 'left', indent: 1 };

    const subCell = rSub.getCell(1);
    subCell.value = opts.subtitle.toUpperCase();
    subCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: opts.theme.accent } };
    subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    const metaCell = rMeta.getCell(1);
    const clientSuffix = opts.clientName ? `   •   Prepared for: ${opts.clientName}` : '';
    metaCell.value = `${opts.metaLine}${clientSuffix}`;
    metaCell.font = { name: FONT_NAME, size: 9, color: { argb: EXCEL_COLORS.slate600 } };
    metaCell.alignment = { vertical: 'top', horizontal: 'left', indent: 1 };

    // Right Brand Badge (Advisor Profile or SIP & SWP FinTech Suite)
    const hasAdvisor = Boolean(profile?.advisorFirm || profile?.advisorName || profile?.advisorRegNo);
    const brandLabel = hasAdvisor ? 'PREPARED BY ADVISORY PRACTICE' : 'SIP & SWP FINTECH SUITE';
    const brandPrimary = hasAdvisor
        ? (profile?.advisorFirm || profile?.advisorName || 'Financial Advisor')
        : 'sipswpcalculator.com';
    const brandSecondaryParts = hasAdvisor
        ? [
            profile?.advisorFirm && profile?.advisorName ? profile.advisorName : '',
            profile?.advisorRegNo || '',
            profile?.advisorContact || '',
        ].filter(Boolean)
        : ['Financial Planning Model', 'Illustrative Projections'];

    const parsedLogo = parseImageDataUri(profile?.logoBase64);
    const rightTopCell = rTitle.getCell(rightCol);
    const rightMidCell = rSub.getCell(rightCol);
    const rightBotCell = rMeta.getCell(rightCol);

    if (parsedLogo) {
        try {
            const imgId = wb.addImage({
                base64: parsedLogo.base64,
                extension: parsedLogo.extension,
            });
            ws.addImage(imgId, {
                tl: { col: rightCol - 0.92, row: rTitle.number - 0.85 },
                ext: { width: 92, height: 34 },
            });
            rightTopCell.value = '';
            rightMidCell.value = brandPrimary;
            rightMidCell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: EXCEL_COLORS.slate900 } };
            rightMidCell.alignment = { vertical: 'bottom', horizontal: 'right', indent: 1 };
            rightBotCell.value = brandSecondaryParts.join(' • ') || 'sipswpcalculator.com';
            rightBotCell.font = { name: FONT_NAME, size: 8, color: { argb: EXCEL_COLORS.slate600 } };
            rightBotCell.alignment = { vertical: 'top', horizontal: 'right', indent: 1 };
        } catch {
            // Fall back cleanly to text badge if base64 image fails
            rightTopCell.value = brandLabel;
            rightMidCell.value = brandPrimary;
            rightBotCell.value = brandSecondaryParts.join(' • ');
        }
    } else {
        rightTopCell.value = brandLabel;
        rightTopCell.font = { name: FONT_NAME, size: 8, bold: true, color: { argb: opts.theme.accent } };
        rightTopCell.alignment = { vertical: 'bottom', horizontal: 'right', indent: 1 };

        rightMidCell.value = brandPrimary;
        rightMidCell.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: EXCEL_COLORS.slate900 } };
        rightMidCell.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };

        rightBotCell.value = brandSecondaryParts.join(' • ');
        rightBotCell.font = { name: FONT_NAME, size: 8.5, color: { argb: EXCEL_COLORS.slate600 } };
        rightBotCell.alignment = { vertical: 'top', horizontal: 'right', indent: 1 };
    }

    // Header Card Daylight Surface + Bottom Border
    for (let r = rTitle.number; r <= rMeta.number; r++) {
        const rowObj = ws.getRow(r);
        for (let c = 1; c <= colCount; c++) {
            const cell = rowObj.getCell(c);
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: c === rightCol ? opts.theme.accentSoft : EXCEL_COLORS.slate50 },
            };
            const border: Partial<ExcelJS.Borders> = {};
            if (r === rMeta.number) {
                border.bottom = { style: 'thin', color: { argb: EXCEL_COLORS.slate200 } };
            }
            if (c === rightCol) {
                border.left = { style: 'thin', color: { argb: opts.theme.accentBorder } };
            }
            cell.border = border;
        }
    }

    const spacer = ws.addRow([]);
    spacer.height = 10;
    return spacer.number;
}

/**
 * Adds a compact 2-row branded banner at the top of secondary schedule/ledger tabs.
 */
export function addSheetBanner(
    ws: ExcelJS.Worksheet,
    opts: {
        title: string;
        subtitle: string;
        colCount: number;
        theme: ExcelThemePalette;
        advisorProfile?: AdvisorProfile | null;
    }
): number {
    const colCount = Math.max(2, opts.colCount);
    const profile = readAdvisorProfile(opts.advisorProfile);
    const rightBrand = profile?.advisorFirm || profile?.advisorName || 'SIP & SWP FinTech Suite • sipswpcalculator.com';

    const accentRow = ws.addRow([]);
    accentRow.height = 5;
    ws.mergeCells(accentRow.number, 1, accentRow.number, colCount);
    for (let c = 1; c <= colCount; c++) {
        accentRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: opts.theme.accent } };
    }

    const bannerRow = ws.addRow([]);
    bannerRow.height = 24;
    const leftEnd = Math.max(1, colCount - 2);
    if (leftEnd > 1) {
        ws.mergeCells(bannerRow.number, 1, bannerRow.number, leftEnd);
    }
    if (colCount - leftEnd > 1) {
        ws.mergeCells(bannerRow.number, leftEnd + 1, bannerRow.number, colCount);
    }

    const leftCell = bannerRow.getCell(1);
    leftCell.value = `${opts.title}   —   ${opts.subtitle}`;
    leftCell.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: EXCEL_COLORS.slate900 } };
    leftCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    const rightCell = bannerRow.getCell(leftEnd + 1);
    rightCell.value = rightBrand;
    rightCell.font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: opts.theme.accent } };
    rightCell.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };

    for (let c = 1; c <= colCount; c++) {
        const cell = bannerRow.getCell(c);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.slate50 } };
        cell.border = { bottom: { style: 'thin', color: { argb: EXCEL_COLORS.slate200 } } };
    }

    const spacer = ws.addRow([]);
    spacer.height = 8;
    return spacer.number;
}

/**
 * Renders horizontal KPI highlight cards on the Summary sheet (1 card per column).
 */
export function addKpiStrip(
    ws: ExcelJS.Worksheet,
    cards: ExcelKpiCard[],
    colCount: number
): void {
    if (cards.length === 0) return;

    const labelRow = ws.addRow([]);
    const valueRow = ws.addRow([]);
    const noteRow = ws.addRow([]);
    labelRow.height = 18;
    valueRow.height = 26;
    noteRow.height = 16;

    const slots = Math.min(cards.length, colCount);
    for (let i = 0; i < slots; i++) {
        const col = i + 1;
        const card = cards[i];
        const tone = card.tone ?? 'emerald';
        let topColor = EXCEL_COLORS.emerald600;
        let bgColor = EXCEL_COLORS.emerald50;
        let borderColor = EXCEL_COLORS.emerald200;

        if (tone === 'amber') {
            topColor = EXCEL_COLORS.amber600;
            bgColor = EXCEL_COLORS.amber50;
            borderColor = EXCEL_COLORS.amber200;
        } else if (tone === 'indigo') {
            topColor = EXCEL_COLORS.indigo600;
            bgColor = EXCEL_COLORS.indigo50;
            borderColor = EXCEL_COLORS.indigo200;
        } else if (tone === 'rose') {
            topColor = EXCEL_COLORS.rose700;
            bgColor = EXCEL_COLORS.rose50;
            borderColor = EXCEL_COLORS.rose200;
        } else if (tone === 'slate') {
            topColor = EXCEL_COLORS.slate700;
            bgColor = EXCEL_COLORS.slate50;
            borderColor = EXCEL_COLORS.slate200;
        }

        const cLabel = labelRow.getCell(col);
        cLabel.value = card.label.toUpperCase();
        cLabel.font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: EXCEL_COLORS.slate600 } };
        cLabel.alignment = { vertical: 'bottom', horizontal: 'left', indent: 1 };
        cLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
        cLabel.border = {
            top: { style: 'medium', color: { argb: topColor } },
            left: { style: 'thin', color: { argb: borderColor } },
            right: { style: 'thin', color: { argb: borderColor } },
        };

        const cVal = valueRow.getCell(col);
        applyValueAndFormat(cVal, card.value, card.numFmt);
        cVal.font = { name: FONT_NAME, size: 13.5, bold: true, color: { argb: EXCEL_COLORS.slate900 } };
        cVal.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        cVal.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
        cVal.border = {
            left: { style: 'thin', color: { argb: borderColor } },
            right: { style: 'thin', color: { argb: borderColor } },
        };

        const cNote = noteRow.getCell(col);
        cNote.value = card.note ?? '';
        cNote.font = { name: FONT_NAME, size: 8, color: { argb: EXCEL_COLORS.slate500 } };
        cNote.alignment = { vertical: 'top', horizontal: 'left', indent: 1 };
        cNote.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
        cNote.border = {
            bottom: { style: 'thin', color: { argb: borderColor } },
            left: { style: 'thin', color: { argb: borderColor } },
            right: { style: 'thin', color: { argb: borderColor } },
        };
    }

    const spacer = ws.addRow([]);
    spacer.height = 10;
}

/**
 * Adds a styled section heading row with a semantic bottom accent border.
 */
export function addSectionHeading(
    ws: ExcelJS.Worksheet,
    title: string,
    colCount: number,
    theme: ExcelThemePalette,
    rightTag = ''
): void {
    const row = ws.addRow([]);
    row.height = 22;
    const leftEnd = rightTag ? Math.max(1, colCount - 1) : colCount;
    if (leftEnd > 1) {
        ws.mergeCells(row.number, 1, row.number, leftEnd);
    }

    const titleCell = row.getCell(1);
    titleCell.value = title.toUpperCase();
    titleCell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: EXCEL_COLORS.slate900 } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left' };

    if (rightTag && colCount > 1) {
        const tagCell = row.getCell(colCount);
        tagCell.value = rightTag;
        tagCell.font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: theme.accent } };
        tagCell.alignment = { vertical: 'middle', horizontal: 'right' };
    }

    for (let c = 1; c <= colCount; c++) {
        row.getCell(c).border = {
            bottom: { style: 'medium', color: { argb: theme.accent } },
        };
    }
}

/**
 * Appends a structured key-value-note section table on Summary sheets.
 * Assumes Summary sheet has 4 columns: Col 1 = Label, Col 2 = Value, Col 3-4 (merged) = Notes.
 * Returns the 1-based Excel row numbers corresponding to each entry in `rows`.
 */
export function addSummaryTableSection(
    ws: ExcelJS.Worksheet,
    opts: {
        title: string;
        rightTag?: string;
        headers: [string, string, string];
        rows: ExcelSummaryRow[];
        colCount: number;
        theme: ExcelThemePalette;
    }
): number[] {
    addSectionHeading(ws, opts.title, opts.colCount, opts.theme, opts.rightTag ?? '');

    const hdrRow = ws.addRow([]);
    hdrRow.height = 22;
    hdrRow.getCell(1).value = opts.headers[0];
    hdrRow.getCell(2).value = opts.headers[1];
    if (opts.colCount >= 3) {
        if (opts.colCount > 3) {
            ws.mergeCells(hdrRow.number, 3, hdrRow.number, opts.colCount);
        }
        hdrRow.getCell(3).value = opts.headers[2];
    }

    for (let c = 1; c <= opts.colCount; c++) {
        const cell = hdrRow.getCell(c);
        cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: EXCEL_COLORS.white } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.slate900 } };
        cell.alignment = {
            vertical: 'middle',
            horizontal: c === 2 ? 'right' : 'left',
            indent: 1,
        };
        cell.border = borderBox(EXCEL_COLORS.slate800, 'thin');
    }

    const rowNumbers: number[] = [];
    opts.rows.forEach((item, idx) => {
        const row = ws.addRow([]);
        row.height = 21;
        rowNumbers.push(row.number);

        if (opts.colCount > 3) {
            ws.mergeCells(row.number, 3, row.number, opts.colCount);
        }

        const isEven = idx % 2 === 1;
        let bg = isEven ? EXCEL_COLORS.slate50 : EXCEL_COLORS.white;
        let valColor = EXCEL_COLORS.slate900;
        let isBold = false;

        if (item.highlight === 'positive') {
            bg = EXCEL_COLORS.emerald50;
            valColor = EXCEL_COLORS.emerald700;
            isBold = true;
        } else if (item.highlight === 'warning') {
            bg = EXCEL_COLORS.amber50;
            valColor = EXCEL_COLORS.amber800;
            isBold = true;
        } else if (item.highlight === 'total') {
            bg = opts.theme.accentSoft;
            valColor = EXCEL_COLORS.slate900;
            isBold = true;
        }

        const cLabel = row.getCell(1);
        cLabel.value = item.label;
        cLabel.font = { name: FONT_NAME, size: 10, bold: isBold, color: { argb: EXCEL_COLORS.slate700 } };
        cLabel.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

        const cVal = row.getCell(2);
        applyValueAndFormat(cVal, item.value, item.numFmt);
        cVal.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: valColor } };
        cVal.alignment = {
            vertical: 'middle',
            horizontal: typeof item.value === 'string' && !item.numFmt ? 'left' : 'right',
            indent: 1,
        };

        if (opts.colCount >= 3) {
            const cNote = row.getCell(3);
            cNote.value = item.note ?? '';
            cNote.font = { name: FONT_NAME, size: 9, color: { argb: EXCEL_COLORS.slate500 } };
            cNote.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        }

        for (let c = 1; c <= opts.colCount; c++) {
            const cell = row.getCell(c);
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
            cell.border = item.highlight === 'total'
                ? {
                    top: { style: 'thin', color: { argb: opts.theme.accent } },
                    bottom: { style: 'double', color: { argb: opts.theme.accent } },
                    left: { style: 'thin', color: { argb: EXCEL_COLORS.slate200 } },
                    right: { style: 'thin', color: { argb: EXCEL_COLORS.slate200 } },
                }
                : borderBox(EXCEL_COLORS.slate200, 'thin');
        }

        if (item.editable) {
            cVal.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.inputBg } };
            cVal.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: EXCEL_COLORS.inputText } };
            cVal.border = borderBox(EXCEL_COLORS.inputBorder, 'thin');
        }
    });

    const spacer = ws.addRow([]);
    spacer.height = 10;
    return rowNumbers;
}

/**
 * Adds a full styled data table with frozen header row, AutoFilter, zebra striping,
 * optional semantic cell styling, optional total row, and auto-fitted column widths.
 */
export function addStyledDataTable(
    ws: ExcelJS.Worksheet,
    opts: {
        columns: ExcelTableColumn[];
        rows: ExcelCellValue[][];
        totalRow?: ExcelCellValue[];
        theme: ExcelThemePalette;
        freezeHeader?: boolean;
        enableAutoFilter?: boolean;
        cellStyler?: (rowIdx: number, colIdx: number, val: ExcelCellValue, cell: ExcelJS.Cell) => void;
    }
): { headerRowNum: number; firstDataRow: number; lastDataRow: number } {
    const colCount = opts.columns.length;
    const hdrRow = ws.addRow(opts.columns.map((c) => c.header));
    hdrRow.height = 28;

    for (let c = 1; c <= colCount; c++) {
        const colDef = opts.columns[c - 1];
        const cell = hdrRow.getCell(c);
        cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: EXCEL_COLORS.white } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: opts.theme.accentDark } };
        cell.alignment = {
            vertical: 'middle',
            horizontal: colDef.align ?? 'left',
            wrapText: true,
        };
        cell.border = borderBox(opts.theme.accentDark, 'thin');
    }

    const headerRowNum = hdrRow.number;
    const firstDataRow = headerRowNum + 1;

    opts.rows.forEach((rowVals, rowIdx) => {
        const row = ws.addRow([]);
        row.height = 21;
        const bg = rowIdx % 2 === 1 ? EXCEL_COLORS.slate50 : EXCEL_COLORS.white;

        for (let c = 1; c <= colCount; c++) {
            const colDef = opts.columns[c - 1];
            const val = rowVals[c - 1] ?? '';
            const cell = row.getCell(c);
            applyValueAndFormat(cell, val, colDef.numFmt);
            cell.font = {
                name: FONT_NAME,
                size: 9.5,
                bold: c === 1,
                color: { argb: c === 1 ? EXCEL_COLORS.slate900 : EXCEL_COLORS.slate700 },
            };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
            cell.alignment = {
                vertical: 'middle',
                horizontal: colDef.align ?? (typeof val === 'number' ? 'right' : 'left'),
            };
            cell.border = borderBox(EXCEL_COLORS.slate200, 'thin');

            if (opts.cellStyler) {
                opts.cellStyler(rowIdx, c - 1, val, cell);
            }
        }
    });

    const lastDataRow = opts.rows.length > 0 ? headerRowNum + opts.rows.length : headerRowNum;

    if (opts.totalRow && opts.rows.length > 0) {
        const totRow = ws.addRow([]);
        totRow.height = 24;
        for (let c = 1; c <= colCount; c++) {
            const colDef = opts.columns[c - 1];
            const val = opts.totalRow[c - 1] ?? '';
            const cell = totRow.getCell(c);
            applyValueAndFormat(cell, val, colDef.numFmt);
            cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: EXCEL_COLORS.slate900 } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: opts.theme.accentSoft } };
            cell.alignment = {
                vertical: 'middle',
                horizontal: colDef.align ?? 'right',
            };
            cell.border = {
                top: { style: 'medium', color: { argb: opts.theme.accent } },
                bottom: { style: 'double', color: { argb: opts.theme.accent } },
                left: { style: 'thin', color: { argb: EXCEL_COLORS.slate200 } },
                right: { style: 'thin', color: { argb: EXCEL_COLORS.slate200 } },
            };
        }
    }

    if (opts.enableAutoFilter !== false && opts.rows.length > 0) {
        ws.autoFilter = {
            from: { row: headerRowNum, column: 1 },
            to: { row: lastDataRow, column: colCount },
        };
    }

    if (opts.freezeHeader !== false) {
        configureWorksheetPrintAndView(ws, {
            tabColorHex: opts.theme.tabColor,
            freezeRow: headerRowNum,
            showGridLines: false,
            landscape: true,
        });
    }

    autoFitTableColumns(ws, opts.columns, opts.rows);

    return { headerRowNum, firstDataRow, lastDataRow };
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
 * Adds a clean disclosure & attribution footer block at the bottom of a worksheet.
 */
export function addDisclosureFooter(
    ws: ExcelJS.Worksheet,
    lines: string[],
    colCount: number
): void {
    const spacer = ws.addRow([]);
    spacer.height = 8;

    lines.forEach((line, idx) => {
        const row = ws.addRow([]);
        row.height = idx === 0 ? 24 : 18;
        ws.mergeCells(row.number, 1, row.number, colCount);
        const cell = row.getCell(1);
        cell.value = line;
        const isFirst = idx === 0;
        cell.font = {
            name: FONT_NAME,
            size: isFirst ? 8.5 : 8,
            italic: !isFirst,
            color: { argb: isFirst ? EXCEL_COLORS.amber800 : EXCEL_COLORS.slate500 },
        };
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
        for (let c = 1; c <= colCount; c++) {
            const cObj = row.getCell(c);
            cObj.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: isFirst ? EXCEL_COLORS.amber50 : EXCEL_COLORS.slate50 },
            };
            cObj.border = isFirst
                ? {
                    left: { style: 'medium', color: { argb: EXCEL_COLORS.amber600 } },
                    top: { style: 'thin', color: { argb: EXCEL_COLORS.amber200 } },
                    right: { style: 'thin', color: { argb: EXCEL_COLORS.amber200 } },
                    bottom: { style: 'thin', color: { argb: EXCEL_COLORS.amber200 } },
                }
                : {
                    left: { style: 'thin', color: { argb: EXCEL_COLORS.slate200 } },
                    right: { style: 'thin', color: { argb: EXCEL_COLORS.slate200 } },
                    bottom: { style: 'thin', color: { argb: EXCEL_COLORS.slate200 } },
                };
        }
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
    cell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: EXCEL_COLORS.inputText } };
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
        cLabel.font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: EXCEL_COLORS.slate700 } };
        cLabel.alignment = { vertical: 'middle', horizontal: 'right' };
        cLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.slate50 } };
        cLabel.border = borderBox(EXCEL_COLORS.slate200, 'thin');

        const cVal = row.getCell(valCol);
        applyValueAndFormat(cVal, item.value, item.numFmt);
        cVal.font = {
            name: FONT_NAME,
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
