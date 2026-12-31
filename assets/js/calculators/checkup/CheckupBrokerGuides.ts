import type { BrokerSource } from '../engines/CheckupTypes.ts';

export interface BrokerGuideConfig {
    title: string;
    formats: string;
    dropTitle: string;
    dropSub: string;
    steps: Array<{ lead: string; strong: string; tail: string }>;
}

export const BROKER_EXPORT_GUIDES: Record<BrokerSource, BrokerGuideConfig> = {
    coin: {
        title: 'Zerodha Coin via Console (Holdings & Tradebook)',
        formats: 'CSV / XLSX / CDSL CAS',
        dropTitle: 'Select Zerodha Console Holdings or Tradebook (CSV / .xlsx)',
        dropSub: 'Skips equity stocks automatically & keeps exact Coin Direct totals',
        steps: [
            { lead: 'Open ', strong: 'Zerodha Console -> Portfolio -> Holdings', tail: ' and filter Mutual Funds.' },
            { lead: 'Click ', strong: 'Download CSV (or .xlsx)', tail: '. Optional: also export Reports -> Tradebook (Mutual Funds) for exact buy dates.' },
            { lead: 'Drop the file below — ', strong: 'equity stocks are skipped automatically', tail: ' if included.' },
        ],
    },
    groww: {
        title: 'Groww Holdings Report or CDSL / CAMS CAS PDF',
        formats: 'CSV / XLSX / CAS PDF',
        dropTitle: 'Select Groww Holdings CSV / .xlsx or CAS PDF',
        dropSub: 'Supports Groww Holdings reports and CDSL e-CAS / MFCentral PDFs',
        steps: [
            { lead: 'Open ', strong: 'Groww -> Reports -> Mutual Fund Holdings (.csv / .xlsx)', tail: ' or open your monthly CDSL e-CAS / MFCentral / CAMS CAS PDF.' },
            { lead: 'If exporting a CAS PDF, choose ', strong: 'Detailed Statement', tail: ' so buy dates are included for FIFO tax harvesting.' },
            { lead: 'Drop the CSV, .xlsx, or PDF below — ', strong: 'everything stays on your device', tail: '.' },
        ],
    },
    angel: {
        title: 'Angel One Demat / SoA Funds (CDSL e-CAS or Holdings)',
        formats: 'CAS PDF / CSV / XLSX',
        dropTitle: 'Select CDSL e-CAS / CAMS PDF or Angel One Holdings CSV',
        dropSub: 'Unlock password-protected CDSL e-CAS locally (PAN in CAPITALS)',
        steps: [
            { lead: 'Open your monthly ', strong: 'CDSL e-CAS PDF email', tail: ' (Demat funds) or download a CAMS / KFintech / MFCentral CAS PDF or Angel One Holdings CSV.' },
            { lead: 'Pick ', strong: 'Detailed Statement', tail: ' across all folios wherever possible so purchase dates are included.' },
            { lead: 'Drop the PDF (unlock with your ', strong: 'PAN in CAPITALS', tail: ') or CSV / .xlsx below.' },
        ],
    },
    cas: {
        title: 'All Brokers via CAS PDF (CAMS / KFintech / CDSL)',
        formats: 'CAS PDF / CSV / XLSX',
        dropTitle: 'Select CAS PDF, CSV, or Excel (.xlsx)',
        dropSub: 'Supports CAMS, KFintech, CDSL e-CAS PDFs, Zerodha Coin & Groww reports',
        steps: [
            { lead: 'Visit ', strong: 'CAMS Online, KFintech, or MFCentral', tail: ' (or open your monthly CDSL / NSDL e-CAS email).' },
            { lead: 'Choose ', strong: 'Detailed Statement', tail: ' across all mutual fund folios so buy dates are included for tax harvesting.' },
            { lead: 'Select the PDF below (or drop a broker ', strong: 'CSV / XLSX export', tail: ') — stays on your device.' },
        ],
    },
};
