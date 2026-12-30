import { AnalyticsService } from '../AnalyticsLogger.ts';

const DONE_STORAGE_KEY = 'sipswp_subscribe_done_v1';
const DISMISS_STORAGE_KEY = 'sipswp_subscribe_dismissed_v1';
const PRO_WAITLIST_DONE_KEY = 'sipswp_pro_waitlist_done_v1';
const WHITE_LABEL_DONE_KEY = 'sipswp_wl_requested_v1';

export interface ExportLeadPromptOptions {
    exportType: 'xlsx' | 'pdf';
    calculatorType: string;
    exportSource: string;
}

function getStorageFlag(storage: Storage | undefined, key: string): boolean {
    if (!storage) return false;
    try {
        return storage.getItem(key) === '1';
    } catch {
        return false;
    }
}

function setStorageFlag(storage: Storage | undefined, key: string): void {
    if (!storage) return;
    try {
        storage.setItem(key, '1');
    } catch {
        // Ignore storage quota/privacy-mode errors
    }
}

/**
 * Shows a non-blocking bottom-right email update card after an Excel or PDF export finishes.
 */
export function showExportLeadPrompt(options: ExportLeadPromptOptions): void {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
        return;
    }
    if (
        getStorageFlag(window.localStorage, DONE_STORAGE_KEY) ||
        getStorageFlag(window.sessionStorage, DISMISS_STORAGE_KEY)
    ) {
        return;
    }

    document.getElementById('export-lead-prompt')?.remove();

    const card = document.createElement('aside');
    card.id = 'export-lead-prompt';
    card.setAttribute('role', 'region');
    card.setAttribute('aria-label', 'Get Excel and tax updates');
    card.className = 'fixed bottom-20 md:bottom-5 right-3 left-3 md:left-auto md:w-[360px] z-modal bg-white border border-emerald-300/90 border-l-4 border-l-emerald-600 rounded-2xl p-4 shadow-modal print:hidden';

    card.innerHTML = `
        <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
                <p class="text-xs font-extrabold uppercase tracking-wider text-emerald-800">File downloaded</p>
                <p class="text-sm font-semibold text-slate-900 mt-0.5 leading-snug">
                    Get updated FY 2026–27 tax &amp; Excel sheets when rules change.
                </p>
            </div>
            <button type="button" id="export-lead-close" aria-label="Dismiss"
                class="w-7 h-7 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center shrink-0 cursor-pointer">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
            </button>
        </div>
        <form id="export-lead-form" class="mt-3 flex items-center gap-2">
            <input type="email" id="export-lead-email" required maxlength="254" autocomplete="email"
                placeholder="you@example.com" aria-label="Email address"
                class="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none">
            <button type="submit" id="export-lead-submit"
                class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer">
                Notify Me
            </button>
        </form>
        <p id="export-lead-status" class="text-[11px] text-slate-500 mt-2">No spam. Only tax or sheet updates.</p>
    `;

    document.body.appendChild(card);

    const closeBtn = document.getElementById('export-lead-close');
    const form = document.getElementById('export-lead-form') as HTMLFormElement | null;
    const emailInput = document.getElementById('export-lead-email') as HTMLInputElement | null;
    const submitBtn = document.getElementById('export-lead-submit') as HTMLButtonElement | null;
    const statusEl = document.getElementById('export-lead-status');

    closeBtn?.addEventListener('click', () => {
        setStorageFlag(window.sessionStorage, DISMISS_STORAGE_KEY);
        card.remove();
    });

    form?.addEventListener('submit', async (event: Event) => {
        event.preventDefault();
        const email = emailInput?.value.trim() || '';
        if (!email || !submitBtn || !statusEl) return;

        submitBtn.disabled = true;
        submitBtn.textContent = 'Saving...';
        statusEl.className = 'text-[11px] text-slate-500 mt-2';
        statusEl.textContent = 'Saving...';

        try {
            const response = await fetch('/api/subscribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email,
                    export_type: options.exportType,
                    source_page: window.location.pathname || '/',
                    calculator_type: options.calculatorType,
                }),
            });
            const data = (await response.json()) as { ok?: boolean; message?: string; error?: string };

            if (!response.ok || !data.ok) {
                throw new Error(data.error || 'Please enter a valid email address.');
            }

            setStorageFlag(window.localStorage, DONE_STORAGE_KEY);
            form.classList.add('hidden');
            statusEl.className = 'text-xs font-semibold text-emerald-700 mt-2';
            statusEl.textContent = data.message || 'Saved. We will email you only when tax rules or Excel sheets update.';

            AnalyticsService.trackGa4Event('email_subscribe', {
                export_source: options.exportSource,
                calculator_type: options.calculatorType,
            });

            window.setTimeout(() => card.remove(), 4000);
        } catch (err) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Notify Me';
            statusEl.className = 'text-[11px] font-semibold text-rose-700 mt-2';
            statusEl.textContent = err instanceof Error ? err.message : 'Could not save your email right now.';
        }
    });
}

/**
 * Binds all expandable Advisor Pack (₹999/yr) waitlist widgets across modals and pages.
 */
export function bindAdvisorPackWaitlists(): void {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
        return;
    }

    const roots = document.querySelectorAll<HTMLElement>('[data-advisor-waitlist-root]');
    if (roots.length === 0) {
        return;
    }

    const alreadyJoined = getStorageFlag(window.localStorage, PRO_WAITLIST_DONE_KEY);
    if (alreadyJoined) {
        roots.forEach((root) => {
            const toggleBtn = root.querySelector<HTMLButtonElement>('[data-waitlist-toggle]');
            const statusEl = root.querySelector<HTMLElement>('[data-waitlist-status]');
            if (toggleBtn) toggleBtn.classList.add('hidden');
            if (statusEl) {
                statusEl.className = 'text-xs font-semibold text-emerald-700';
                statusEl.textContent = 'You are on the Advisor Pack early-access waitlist.';
                statusEl.classList.remove('hidden');
            }
        });
    }

    if (document.body.dataset.advisorWaitlistBound === '1') {
        return;
    }
    document.body.dataset.advisorWaitlistBound = '1';

    document.addEventListener('click', (event: Event) => {
        const target = event.target as HTMLElement | null;
        const toggleBtn = target?.closest<HTMLButtonElement>('[data-waitlist-toggle]');
        if (!toggleBtn) return;

        const root = toggleBtn.closest<HTMLElement>('[data-advisor-waitlist-root]');
        const form = root?.querySelector<HTMLFormElement>('[data-waitlist-form]');
        const statusEl = root?.querySelector<HTMLElement>('[data-waitlist-status]');
        const emailInput = root?.querySelector<HTMLInputElement>('[data-waitlist-email]');
        if (!form) return;

        const isHidden = form.classList.contains('hidden');
        form.classList.toggle('hidden', !isHidden);
        if (statusEl) {
            statusEl.classList.toggle('hidden', !isHidden);
        }
        toggleBtn.setAttribute('aria-expanded', isHidden ? 'true' : 'false');
        if (isHidden) {
            emailInput?.focus();
        }
    });

    document.addEventListener('submit', async (event: Event) => {
        const form = event.target as HTMLFormElement | null;
        if (!form || !form.matches('[data-waitlist-form]')) {
            return;
        }
        event.preventDefault();

        const root = form.closest<HTMLElement>('[data-advisor-waitlist-root]');
        const source = root?.getAttribute('data-waitlist-source') || 'for_advisors';
        const emailInput = form.querySelector<HTMLInputElement>('[data-waitlist-email]');
        const submitBtn = form.querySelector<HTMLButtonElement>('[data-waitlist-submit]');
        const statusEl = root?.querySelector<HTMLElement>('[data-waitlist-status]');
        const toggleBtn = root?.querySelector<HTMLButtonElement>('[data-waitlist-toggle]');
        const email = emailInput?.value.trim() || '';

        if (!email || !submitBtn || !statusEl) return;

        submitBtn.disabled = true;
        submitBtn.textContent = 'Saving...';
        statusEl.className = 'text-micro text-slate-600';
        statusEl.textContent = 'No payment now — notifies you first when Advisor Pack launches.';
        statusEl.classList.remove('hidden');

        try {
            const response = await fetch('/api/subscribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email,
                    export_type: 'pro_pack',
                    source_page: window.location.pathname || '/',
                    calculator_type: source,
                }),
            });
            const data = (await response.json()) as { ok?: boolean; message?: string; error?: string };

            if (!response.ok || !data.ok) {
                throw new Error(data.error || 'Please enter a valid email address.');
            }

            setStorageFlag(window.localStorage, PRO_WAITLIST_DONE_KEY);
            form.classList.add('hidden');
            toggleBtn?.classList.add('hidden');
            statusEl.className = 'text-xs font-semibold text-emerald-700';
            statusEl.textContent = data.message || 'Added to the Advisor Pack waitlist. We will email you first when it opens.';

            AnalyticsService.trackGa4Event('advisor_pack_waitlist', {
                export_source: source,
                calculator_type: 'pro_pack',
            });
        } catch (err) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Join Waitlist';
            statusEl.className = 'text-micro font-semibold text-rose-700';
            statusEl.textContent = err instanceof Error ? err.message : 'Could not save your email right now.';
        }
    });
}

/**
 * Binds the ₹5,000 48-hour white-label setup request form on /for-advisors.
 */
export function bindWhiteLabelSetupForm(): void {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
        return;
    }

    const form = document.getElementById('white-label-form') as HTMLFormElement | null;
    const emailInput = document.getElementById('white-label-email') as HTMLInputElement | null;
    const notesInput = document.getElementById('white-label-notes') as HTMLInputElement | null;
    const submitBtn = document.getElementById('white-label-submit') as HTMLButtonElement | null;
    const statusEl = document.getElementById('white-label-status');

    if (!form || !emailInput || !submitBtn || !statusEl) {
        return;
    }

    if (getStorageFlag(window.localStorage, WHITE_LABEL_DONE_KEY)) {
        form.classList.add('hidden');
        statusEl.className = 'text-xs font-semibold text-emerald-700';
        statusEl.textContent = 'Request received. We will email you within 24 hours with a sample PDF branded for your firm.';
        return;
    }

    if (form.dataset.bound === '1') {
        return;
    }
    form.dataset.bound = '1';

    form.addEventListener('submit', async (event: Event) => {
        event.preventDefault();
        const email = emailInput.value.trim();
        const notes = notesInput?.value.trim() || '';
        if (!email) return;

        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending...';
        statusEl.className = 'text-micro text-slate-600';
        statusEl.textContent = 'No advance payment needed — we send a sample branded PDF first.';

        try {
            const response = await fetch('/api/subscribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email,
                    export_type: 'white_label_5k',
                    source_page: window.location.pathname || '/for-advisors',
                    calculator_type: 'white_label_5k',
                    notes,
                }),
            });
            const data = (await response.json()) as { ok?: boolean; message?: string; error?: string };

            if (!response.ok || !data.ok) {
                throw new Error(data.error || 'Please enter a valid email address.');
            }

            setStorageFlag(window.localStorage, WHITE_LABEL_DONE_KEY);
            form.classList.add('hidden');
            statusEl.className = 'text-xs font-semibold text-emerald-700';
            statusEl.textContent = data.message || 'Request received. We will email you within 24 hours with a sample PDF branded for your firm.';

            AnalyticsService.trackGa4Event('white_label_request', {
                export_source: 'for_advisors',
                calculator_type: 'white_label_5k',
            });
        } catch (err) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Request 48-Hour Setup';
            statusEl.className = 'text-micro font-semibold text-rose-700';
            statusEl.textContent = err instanceof Error ? err.message : 'Could not save your email right now.';
        }
    });
}

