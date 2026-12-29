import { DOMAdapter } from '../../adapters/DOMAdapter';
import { ModalScrollLockHelper } from '../helpers/ModalScrollLockHelper';
import { NaturalLanguageQueryParser } from '../helpers/NaturalLanguageQueryParser';

export interface CommandItem {
    id: string;
    title: string;
    description: string;
    category: 'Calculator' | 'Guide' | 'Tax & Rules' | 'Formula';
    url?: string;
    icon: string;
    action?: () => void;
}

export const COMMAND_ITEMS: CommandItem[] = [
    {
        id: 'calc-sip',
        title: 'SIP Calculator',
        description: 'Calculate future wealth with monthly systematic investments & step-up compounding.',
        category: 'Calculator',
        url: '/sip-calculator',
        icon: '📈'
    },
    {
        id: 'calc-swp',
        title: 'SWP Calculator',
        description: 'Plan systematic monthly retirement pension and portfolio longevity.',
        category: 'Calculator',
        url: '/swp-calculator',
        icon: '🏖️'
    },
    {
        id: 'calc-1-cr-swp',
        title: '1 Crore SWP Calculator',
        description: 'Model monthly pension payouts, longevity & tax savings from a ₹1 Crore corpus.',
        category: 'Calculator',
        url: '/1-crore-swp-calculator',
        icon: '🏦'
    },
    {
        id: 'calc-50-lakh-swp',
        title: '50 Lakh SWP Calculator',
        description: 'Model monthly pension payouts, longevity & tax savings from a ₹50 Lakh corpus.',
        category: 'Calculator',
        url: '/50-lakh-swp-calculator',
        icon: '🛡️'
    },
    {
        id: 'calc-25-lakh-swp',
        title: '25 Lakh SWP Calculator',
        description: 'Model monthly pension payouts, longevity & tax savings from a ₹25 Lakh corpus.',
        category: 'Calculator',
        url: '/25-lakh-swp-calculator',
        icon: '🛡️'
    },
    {
        id: 'calc-2-crore-swp',
        title: '2 Crore SWP Calculator',
        description: 'Model monthly pension payouts, longevity & tax savings from a ₹2 Crore corpus.',
        category: 'Calculator',
        url: '/2-crore-swp-calculator',
        icon: '🏦'
    },
    {
        id: 'calc-75l-swp',
        title: '75 Lakh SWP Calculator',
        description: 'Model monthly pension payouts, longevity & tax savings from a ₹75 Lakh corpus.',
        category: 'Calculator',
        url: '/75-lakh-swp-calculator',
        icon: '🛡️'
    },
    {
        id: 'calc-lumpsum',
        title: 'Lumpsum Calculator',
        description: 'Calculate wealth growth on one-time mutual fund investments.',
        category: 'Calculator',
        url: '/lumpsum-calculator',
        icon: '💰'
    },
    {
        id: 'calc-stepup',
        title: 'Step-Up SIP Calculator',
        description: 'See faster corpus growth with annual 5% to 15% SIP step-ups.',
        category: 'Calculator',
        url: '/sip-step-up-calculator',
        icon: '🚀'
    },
    {
        id: 'calc-first-crore',
        title: 'My First Crore Rush',
        description: 'Calculate exact monthly SIP required to reach ₹1 Crore in 5, 8, or 10 years.',
        category: 'Calculator',
        url: '/my-first-crore-calculator',
        icon: '🎯'
    },
    {
        id: 'calc-retirement',
        title: 'Retirement Calculator',
        description: 'Plan your retirement corpus, post-retirement monthly expenses, and financial independence.',
        category: 'Calculator',
        url: '/retirement-calculator',
        icon: '🌴'
    },
    {
        id: 'calc-target-corpus',
        title: 'Target Corpus Calculator',
        description: 'Find the required monthly investment to build your desired target wealth goal.',
        category: 'Calculator',
        url: '/target-corpus-calculator',
        icon: '🎯'
    },
    {
        id: 'calc-reach-5-cr',
        title: 'Reach ₹5 Crore via SIP',
        description: 'Calculate timeline and monthly investment needed to build a ₹5 Crore milestone.',
        category: 'Calculator',
        url: '/reach-5-crore-via-sip',
        icon: '🏆'
    },
    {
        id: 'calc-reach-2-cr',
        title: '2 Crore SIP Calculator',
        description: 'Calculate monthly SIP and step-up compounding needed to reach ₹2 Crores.',
        category: 'Calculator',
        url: '/2-crore-sip-calculator',
        icon: '🎯'
    },
    {
        id: 'calc-reach-3-cr',
        title: '3 Crore SIP Calculator',
        description: 'Calculate monthly SIP and step-up compounding needed to reach ₹3 Crores.',
        category: 'Calculator',
        url: '/3-crore-sip-calculator',
        icon: '🎯'
    },
    {
        id: 'calc-sip-5k',
        title: '₹5,000 Monthly SIP Calculator',
        description: 'See how compounding builds a long-term corpus with ₹5,000/month.',
        category: 'Calculator',
        url: '/sip-5000-per-month',
        icon: '🌱'
    },
    {
        id: 'calc-sip-10k',
        title: '₹10,000 Monthly SIP Calculator',
        description: 'Explore wealth generation, milestone targets, and returns with a ₹10,000/month SIP.',
        category: 'Calculator',
        url: '/sip-10000-per-month',
        icon: '💼'
    },
    {
        id: 'calc-sip-15k',
        title: '₹15,000 Monthly SIP Calculator',
        description: 'Mid-career wealth generation and 10% step-up compounding with ₹15,000/month.',
        category: 'Calculator',
        url: '/sip-15000-per-month',
        icon: '📈'
    },
    {
        id: 'calc-sip-20k',
        title: '₹20,000 Monthly SIP Calculator',
        description: 'Urban wealth accelerator and 10% step-up compounding with ₹20,000/month.',
        category: 'Calculator',
        url: '/sip-20000-per-month',
        icon: '📈'
    },
    {
        id: 'calc-sip-25k',
        title: '₹25,000 Monthly SIP Calculator',
        description: 'Multi-decade wealth generation and 10% step-up compounding with ₹25,000/month.',
        category: 'Calculator',
        url: '/sip-25000-per-month',
        icon: '📈'
    },
    {
        id: 'calc-sip-50k',
        title: '₹50,000 Monthly SIP Calculator',
        description: 'High-earner wealth accelerator and milestone roadmap with ₹50,000/month.',
        category: 'Calculator',
        url: '/sip-50000-per-month',
        icon: '🚀'
    },
    {
        id: 'calc-sip-1-lakh',
        title: '₹1 Lakh Monthly SIP Calculator',
        description: 'Ultra-HNI wealth acceleration, multi-decade compounding & step-up with ₹1 Lakh/month.',
        category: 'Calculator',
        url: '/sip-1-lakh-per-month',
        icon: '💎'
    },
    {
        id: 'calc-ci',
        title: 'Compound Interest Calculator',
        description: 'Calculate compound interest with custom compounding frequencies and principal growth.',
        category: 'Calculator',
        url: '/compound-interest-calculator',
        icon: '🔄'
    },
    {
        id: 'calc-cagr',
        title: 'CAGR Calculator',
        description: 'Compute Compound Annual Growth Rate across investments and multi-year timeframes.',
        category: 'Calculator',
        url: '/cagr-calculator',
        icon: '📊'
    },
    {
        id: 'calc-emi',
        title: 'EMI Calculator',
        description: 'Calculate monthly home, car, or personal loan EMIs, interest payable, and amortization.',
        category: 'Calculator',
        url: '/emi-calculator',
        icon: '🏠'
    },
    {
        id: 'calc-inflation',
        title: 'Inflation Calculator',
        description: 'Forecast the future purchasing power of money and inflation-adjusted living costs.',
        category: 'Calculator',
        url: '/inflation-calculator',
        icon: '📉'
    },
    {
        id: 'calc-ppf',
        title: 'PPF Calculator',
        description: 'Public Provident Fund calculation with guaranteed government interest and tax-free returns.',
        category: 'Calculator',
        url: '/ppf-calculator',
        icon: '🛡️'
    },
    {
        id: 'calc-fd',
        title: 'FD Calculator',
        description: 'Fixed Deposit maturity value, cumulative interest, and senior citizen rate bonuses.',
        category: 'Calculator',
        url: '/fd-calculator',
        icon: '🏦'
    },
    {
        id: 'calc-gratuity',
        title: 'Gratuity Calculator',
        description: 'Calculate statutory gratuity payout under Payment of Gratuity Act 1972 & Section 10(10) tax exemption.',
        category: 'Calculator',
        url: '/gratuity-calculator',
        icon: '💼'
    },
    {
        id: 'calc-nps',
        title: 'NPS Calculator',
        description: 'Calculate National Pension System Tier-1 corpus, 60% tax-free lump sum & monthly annuity pension.',
        category: 'Calculator',
        url: '/nps-calculator',
        icon: '🏛️'
    },
    {
        id: 'calc-epf',
        title: 'EPF & VPF Calculator',
        description: 'Calculate Employees Provident Fund & VPF maturity at 8.25% EPFO interest with ₹15,000 EPS cap.',
        category: 'Calculator',
        url: '/epf-calculator',
        icon: '🏢'
    },
    {
        id: 'calc-ltcg-tax',
        title: 'LTCG Tax & Harvesting Calculator',
        description: 'Calculate Section 198 (formerly Section 112A) 12.5% LTCG tax, ₹1,25,000 annual harvesting savings & March–April splits.',
        category: 'Calculator',
        url: '/ltcg-tax-calculator',
        icon: '⚖️'
    },
    {
        id: 'calc-income-tax',
        title: 'Income Tax & HRA Calculator',
        description: 'Compare Old vs FY 2025-26 New Tax Regime (₹12 Lakh 87A rebate) & Section 10(13A) HRA exemption.',
        category: 'Calculator',
        url: '/income-tax-calculator',
        icon: '🧾'
    },
    {
        id: 'calc-post-retirement',
        title: 'Post-Retirement Calculator',
        description: 'Multi-stream asset drawdown planner: Gratuity, NPS lump sum, guaranteed pension, and inflation-indexed SWP.',
        category: 'Calculator',
        url: '/post-retirement-calculator',
        icon: '🌴'
    },
    {
        id: 'studio-portfolio-checkup',
        title: 'Portfolio & Fee Check-up',
        description: 'Analyse CAMS/KFintech CAS PDF to Excel, Multi-PAN ₹1,25,000 tax-harvest pack, 3-Year Crash Cushion & FD vs SWP.',
        category: 'Tax & Rules',
        url: '/portfolio-checkup',
        icon: '🔎'
    },
    {
        id: 'hub-for-advisors',
        title: 'For Advisors, SEBI RIAs & CAs',
        description: 'Private CAS analyser, March 31 tax Excel sheet, branded client PDFs & website calculator embeds.',
        category: 'Guide',
        url: '/for-advisors',
        icon: '💼'
    },
    {
        id: 'guide-cagr-xirr',
        title: 'CAGR vs XIRR Explained',
        description: 'Understand the difference between point-to-point and periodic cashflow returns.',
        category: 'Guide',
        url: '/resources',
        icon: '📚'
    },
    {
        id: 'tax-ltcg-112a',
        title: 'Equity LTCG Tax (Section 198 / 112A)',
        description: 'Equity mutual fund capital gains rules: ₹1,25,000 annual exemption & 12.5% tax rate.',
        category: 'Tax & Rules',
        url: '/glossary',
        icon: '⚖️'
    },
    {
        id: 'formula-annuity',
        title: 'SIP Annuity Due Mathematical Formula',
        description: 'FV = P × [((1+r)^n - 1) / r] × (1+r) mathematical proof.',
        category: 'Formula',
        url: '#master-financial-future',
        icon: '📐'
    }
];

export class CommandPaletteController {
    private dom: DOMAdapter;
    private onQuickApply?: (params: { sip?: number; years?: number; rate?: number }) => void;
    private modal: HTMLDialogElement | null = null;
    private input: HTMLInputElement | null = null;
    private resultsContainer: HTMLElement | null = null;
    private selectedIndex: number = 0;
    private filteredItems: CommandItem[] = [];

    constructor(dom: DOMAdapter, onQuickApply?: (params: { sip?: number; years?: number; rate?: number }) => void) {
        this.dom = dom;
        this.onQuickApply = onQuickApply;
    }

    init(): void {
        this.modal = this.dom.getElement<HTMLDialogElement>('command-palette-modal');
        this.input = this.dom.getElement<HTMLInputElement>('command-palette-input');
        this.resultsContainer = this.dom.getElement('command-palette-results');

        if (!this.modal || !this.input || !this.resultsContainer) return;

        // Global hotkey listener (Cmd+K / Ctrl+K)
        window.addEventListener('keydown', (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                this.toggle();
            }
        });

        // Trigger buttons (Desktop pill & Mobile/Tablet menu action)
        const openButtons = document.querySelectorAll('#open-command-palette-btn, .open-command-palette-btn');
        openButtons.forEach((btn) => {
            btn.addEventListener('click', () => this.open(btn as HTMLElement));
        });

        // Close on backdrop click
        this.modal.addEventListener('click', (e) => {
            if (e.target === this.modal) {
                this.close();
            }
        });

        // Close on Escape or native dialog cancellation
        this.modal.addEventListener('cancel', () => {
            ModalScrollLockHelper.unlock();
        });

        // Input filtering
        this.input.addEventListener('input', () => {
            this.filter(this.input?.value || '');
        });

        // Keyboard navigation scoped to modal dialog container to prevent any background scroll bleed
        this.modal.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                e.stopPropagation();
                this.navigate(1);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                e.stopPropagation();
                this.navigate(-1);
            } else if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                this.selectActive();
            }
        });

        this.filter('');
    }

    open(triggerElement?: HTMLElement): void {
        if (!this.modal) return;
        this.modal.showModal();
        ModalScrollLockHelper.lock(triggerElement);
        if (this.input) {
            this.input.value = '';
            this.filter('');
            this.input.focus();
        }
    }

    close(): void {
        if (!this.modal) return;
        this.modal.close();
        ModalScrollLockHelper.unlock();
    }

    toggle(): void {
        if (!this.modal) return;
        if (this.modal.open) {
            this.close();
        } else {
            this.open();
        }
    }

    private parseNaturalLanguage(query: string): CommandItem | null {
        const parsed = NaturalLanguageQueryParser.parse(query);
        if (!parsed.isValid) return null;

        return {
            id: 'dynamic-nlp-action',
            title: `⚡ Quick-Apply: ${parsed.summaryText || 'Calculated Scenario'}`,
            description: 'Instant natural language parameter execution',
            category: 'Calculator',
            icon: '🚀',
            action: () => {
                if (this.onQuickApply) {
                    this.onQuickApply({
                        sip: parsed.sip,
                        years: parsed.years,
                        rate: parsed.rate
                    });
                }
                const calcSection = document.getElementById('calculator-section') || document.getElementById('calculator-app');
                if (calcSection) {
                    window.scrollTo({ top: calcSection.offsetTop, behavior: 'smooth' });
                }
            }
        };
    }

    private filter(query: string): void {
        const q = query.trim().toLowerCase();
        if (!q) {
            this.filteredItems = [...COMMAND_ITEMS];
        } else {
            this.filteredItems = COMMAND_ITEMS.filter(item => 
                item.title.toLowerCase().includes(q) ||
                item.description.toLowerCase().includes(q) ||
                item.category.toLowerCase().includes(q)
            );

            const nlpItem = this.parseNaturalLanguage(q);
            if (nlpItem) {
                this.filteredItems.unshift(nlpItem);
            }
        }
        this.selectedIndex = 0;
        this.renderResults();
    }

    private navigate(direction: number): void {
        if (this.filteredItems.length === 0) return;
        this.selectedIndex = (this.selectedIndex + direction + this.filteredItems.length) % this.filteredItems.length;
        this.renderResults();
        
        const activeEl = this.resultsContainer?.querySelector<HTMLElement>(`[data-index="${this.selectedIndex}"]`);
        if (this.resultsContainer && activeEl) {
            const containerTop = this.resultsContainer.scrollTop;
            const containerHeight = this.resultsContainer.clientHeight;
            const elTop = activeEl.offsetTop - this.resultsContainer.offsetTop;
            const elHeight = activeEl.offsetHeight;

            if (elTop < containerTop) {
                this.resultsContainer.scrollTop = elTop;
            } else if (elTop + elHeight > containerTop + containerHeight) {
                this.resultsContainer.scrollTop = elTop + elHeight - containerHeight;
            }
        }
    }

    private selectActive(): void {
        if (this.filteredItems.length === 0) return;
        const item = this.filteredItems[this.selectedIndex];
        if (item.action) {
            item.action();
            this.close();
        } else if (item.url) {
            this.close();
            window.location.href = item.url;
        }
    }

    private renderResults(): void {
        if (!this.resultsContainer) return;
        this.resultsContainer.innerHTML = '';

        if (this.filteredItems.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'py-8 text-center text-xs font-semibold text-slate-500';
            empty.textContent = 'No matching financial calculators or guides found.';
            this.resultsContainer.appendChild(empty);
            return;
        }

        this.filteredItems.forEach((item, index) => {
            const isSelected = index === this.selectedIndex;
            const row = document.createElement('a');
            row.href = item.url || '#';
            row.dataset.index = String(index);
            row.className = `flex items-center justify-between p-3 rounded-2xl transition-all cursor-pointer ${
                isSelected ? 'bg-emerald-50 text-emerald-950 border border-emerald-200 shadow-2xs' : 'hover:bg-slate-50 text-slate-700'
            }`;

            row.innerHTML = `
                <div class="flex items-center gap-3 min-w-0">
                    <span class="flex items-center justify-center w-8 h-8 rounded-xl ${isSelected ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'} text-sm shrink-0">
                        ${item.icon}
                    </span>
                    <div class="min-w-0">
                        <div class="text-xs sm:text-sm font-bold truncate ${isSelected ? 'text-emerald-900' : 'text-slate-800'}">${item.title}</div>
                        <div class="text-[11px] text-slate-500 truncate">${item.description}</div>
                    </div>
                </div>
                <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md ${
                    isSelected ? 'bg-emerald-200/80 text-emerald-800' : 'bg-slate-100 text-slate-500'
                } shrink-0 ml-2">
                    ${item.category}
                </span>
            `;

            row.addEventListener('click', (e) => {
                if (item.action) {
                    e.preventDefault();
                    item.action();
                    this.close();
                } else if (item.url) {
                    this.close();
                }
            });

            this.resultsContainer?.appendChild(row);
        });
    }
}
