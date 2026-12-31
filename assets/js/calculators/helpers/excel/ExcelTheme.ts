import type ExcelJS from 'exceljs';
import type { AdvisorProfile } from '../../controllers/PdfExportController.ts';
import { DEFAULT_THEME_COLORS } from '../../constants/ThemeTokens.ts';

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

export const EXCEL_FONT_NAME = 'Calibri';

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
