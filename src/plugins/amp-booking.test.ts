import { describe, it, expect, afterEach } from 'vitest';
import { Editor } from '../core/Editor';
import type { Plugin } from '../core/Plugin';
import { AmpBookingPlugin, addAmpBooking, createAmpBookingPlugin, updateAmpBooking, AMP_BOOKING_INSERT_COMMAND } from './amp-booking';
import { SourceCodePlugin } from './source-code';
import { cleanHtml } from './paste-cleanup';
import { buildPreviewHtml, playBookingClick } from './side-preview';
import { AmpBookingConfigError, readStoredAmpBookingConfig } from '../amp/booking/bookingConfig';
import { renderAmpBookingBlock } from '../amp/booking/bookingRenderer';
import type { AmpBookingConfig } from '../amp/booking/types';
import { toAmpEmail } from '../amp';

const editors: Editor[] = [];

afterEach(() => {
    editors.splice(0).forEach((ed) => ed.destroy());
    document.body.innerHTML = '';
});

function mount(html: string, plugins: Plugin[] = [AmpBookingPlugin]): Editor {
    const ta = document.createElement('textarea');
    ta.value = html;
    document.body.appendChild(ta);
    const ed = new Editor(ta, plugins);
    editors.push(ed);
    return ed;
}

const booking: AmpBookingConfig = {
    action: 'https://example.com/api/book',
    from: '2026-12-14',
    to: '2027-01-15',
    times: ['02:00 PM', '04:00 PM', '06:00 PM'],
};

describe('addAmpBooking', () => {
    it('inserts a booking block that converts to an AMP booking', () => {
        const ed = mount('<p>one</p>');
        window.getSelection()!.removeAllRanges();
        const block = addAmpBooking(ed, booking)!;
        expect(block.className).toBe('play-editor-amp-booking');
        expect(block.nextElementSibling!.outerHTML).toBe('<p><br></p>');
        const result = toAmpEmail(ed.getContent());
        expect(result.valid).toBe(true);
        expect(result.html).toContain('action-xhr="https://example.com/api/book"');
    });

    it('throws every config problem and inserts nothing', () => {
        const ed = mount('<p>one</p>');
        expect(() => addAmpBooking(ed, { ...booking, times: [] })).toThrow(AmpBookingConfigError);
        expect(ed.editorArea.querySelector('.play-editor-amp-booking')).toBeNull();
    });

    it('returns null without the plugin or while the source view is open', () => {
        expect(addAmpBooking(mount('<p>x</p>', []), booking)).toBeNull();
        const ed = mount('<p>x</p>', [AmpBookingPlugin, SourceCodePlugin]);
        ed.toolbar.querySelector<HTMLButtonElement>('button[title="Source Code"]')!.click();
        expect(addAmpBooking(ed, booking)).toBeNull();
    });

    it('is reachable as a command, and stores the plugin\'s default design', () => {
        const ed = mount('<p>x</p>', [createAmpBookingPlugin({ defaultStyle: { buttonColor: '#7c6cf0' } })]);
        expect(ed.hasCommand(AMP_BOOKING_INSERT_COMMAND)).toBe(true);
        expect(readStoredAmpBookingConfig(addAmpBooking(ed, booking)!).style).toEqual({ buttonColor: '#7c6cf0' });
        expect(() => createAmpBookingPlugin({ defaultStyle: { buttonColor: 'red' } })).toThrow(AmpBookingConfigError);
    });
});

describe('updateAmpBooking', () => {
    it('keeps what the patch does not name, and removes what it sets to undefined', () => {
        const ed = mount('<p>x</p>');
        const block = addAmpBooking(ed, { ...booking, confirmText: 'Book it' })!;
        const next = updateAmpBooking(ed, block, { times: ['10:00 AM'], confirmText: undefined })!;
        expect(readStoredAmpBookingConfig(next)).toEqual({ ...booking, times: ['10:00 AM'] });
    });

    it('leaves the booking as it was when the result is invalid', () => {
        const ed = mount('<p>x</p>');
        const block = addAmpBooking(ed, booking)!;
        expect(() => updateAmpBooking(ed, block, { to: '2026-01-01' })).toThrow(AmpBookingConfigError);
        expect(ed.editorArea.contains(block)).toBe(true);
    });
});

describe('the booking dialog', () => {
    const modal = (ed: Editor) => ed.container.querySelector('.play-editor-modal')!;
    const set = (ed: Editor, name: string, value: string) => {
        const el = modal(ed).querySelector<HTMLInputElement>(`[name="${name}"]`)!;
        if (el.getAttribute('type') === 'checkbox') el.checked = value === 'true';
        else el.value = value;
        el.dispatchEvent(new Event(el.getAttribute('type') === 'checkbox' ? 'change' : 'input', { bubbles: true }));
    };
    const save = (ed: Editor) => modal(ed).querySelector<HTMLButtonElement>('.play-editor-modal-submit')!.click();

    it('starts a new booking from today to the end of next month, every day, and stores only what differs from the defaults', () => {
        const ed = mount('<p>x</p>');
        ed.toolbar.querySelector<HTMLButtonElement>('button[title="Insert AMP Booking"]')!.click();
        const today = new Date();
        const iso = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())).toISOString().slice(0, 10);
        expect(modal(ed).querySelector<HTMLInputElement>('[name="from"]')!.value).toBe(iso);
        const endOfNextMonth = new Date(Date.UTC(today.getFullYear(), today.getMonth() + 2, 0)).toISOString().slice(0, 10);
        expect(modal(ed).querySelector<HTMLInputElement>('[name="to"]')!.value).toBe(endOfNextMonth);
        expect([0, 1, 2, 3, 4, 5, 6].map(d => modal(ed).querySelector<HTMLInputElement>(`[name="day${d}"]`)!.checked)).toEqual([true, true, true, true, true, true, true]);
        save(ed);
        expect(modal(ed).querySelector('.play-editor-modal-error')!.textContent).toContain('needs an endpoint');

        set(ed, 'action', 'https://example.com/api/book');
        set(ed, 'from', '2026-12-14');
        set(ed, 'to', '2026-12-31');
        set(ed, 'day0', '');
        set(ed, 'exclude', '2026-12-25, 2026-12-26');
        set(ed, 'times', '02:00 PM | 04:00 PM');
        save(ed);
        expect(readStoredAmpBookingConfig(ed.editorArea.querySelector('.play-editor-amp-booking')!)).toEqual({
            action: 'https://example.com/api/book', from: '2026-12-14', to: '2026-12-31',
            weekdays: [1, 2, 3, 4, 5, 6], exclude: ['2026-12-25', '2026-12-26'], times: ['02:00 PM', '04:00 PM'],
        });
    });

    it('flags a badly written date as you type, and a bad slot on save', () => {
        const ed = mount('<p>x</p>');
        addAmpBooking(ed, booking)!.click();
        set(ed, 'from', '14/12/2026');
        const from = modal(ed).querySelector('[name="from"]')!;
        expect(document.getElementById(from.getAttribute('aria-describedby')!)!.textContent).toBe('Write it YYYY-MM-DD, e.g. 2026-12-14.');
        set(ed, 'from', '2026-12-14');
        set(ed, 'times', "2 o'clock");
        save(ed);
        expect(modal(ed).querySelector('.play-editor-modal-error')!.textContent).toContain('Time 1:');
    });
});

describe('booking blocks and other content', () => {
    it('keeps a pasted block\'s settings, and drops them anywhere else', () => {
        const full: AmpBookingConfig = { ...booking, weekdays: [1, 3], exclude: ['2026-12-16'], askEmail: true, style: { buttonColor: '#7c6cf0' } };
        const pasted = document.createElement('div');
        pasted.innerHTML = cleanHtml(renderAmpBookingBlock(full, document).outerHTML);
        expect(readStoredAmpBookingConfig(pasted.querySelector('.play-editor-amp-booking')!)).toEqual(full);
        pasted.innerHTML = cleanHtml('<div data-from="2026-12-14" data-times="2 PM" data-ask-email>hi</div>');
        expect(pasted.querySelector('[data-from], [data-times], [data-ask-email]')).toBeNull();
    });
});

describe('the booking in the side preview', () => {
    const draw = () => {
        const frame = document.createElement('div');
        frame.innerHTML = buildPreviewHtml(renderAmpBookingBlock(booking, document).outerHTML, {}, { version: 'amp' });
        document.body.appendChild(frame);
        return frame;
    };

    it('shows the fallback in the HTML version and the calendar in the AMP version, sending nothing', () => {
        expect(buildPreviewHtml(renderAmpBookingBlock(booking, document).outerHTML, {}, { version: 'html' })).toContain('This email lets you book a time');
        const frame = draw();
        expect(frame.textContent).toContain('December 2026');
        expect(frame.querySelector('style')!.textContent).toContain('.pe-bk-1 .pe-bk-day[selected]');
        expect(frame.querySelector('amp-selector, [on], [action-xhr], input[type="hidden"]')).toBeNull();
    });

    it('acts it out: months, a day, a slot with Confirm beside it, then what would be booked', () => {
        const frame = draw();
        const pages = Array.from(frame.querySelectorAll<HTMLElement>('[data-pe-month]'));
        playBookingClick(frame.querySelector('[data-pe-goto="1"]')!);
        expect(pages.map(p => p.hidden)).toEqual([true, false]);
        playBookingClick(frame.querySelector('[data-pe-goto="0"]')!);
        expect(pages.map(p => p.hidden)).toEqual([false, true]);

        const times = frame.querySelector<HTMLElement>('[data-pe-times]')!;
        expect(times.hidden).toBe(true);
        playBookingClick(frame.querySelector('[data-pe-day="2026-12-16"]')!);
        expect(frame.querySelector('[data-pe-day="2026-12-16"]')!.hasAttribute('selected')).toBe(true);
        expect(times.hidden).toBe(false);

        playBookingClick(frame.querySelector('[data-pe-slot="04:00 PM"]')!);
        const shown = Array.from(frame.querySelectorAll<HTMLElement>('[data-pe-confirm]')).filter(c => !c.hidden).map(c => c.getAttribute('data-pe-confirm'));
        expect(shown).toEqual(['04:00 PM']);

        playBookingClick(frame.querySelector('[data-pe-confirm="04:00 PM"]')!);
        expect(frame.textContent).toContain('Preview: would book Wed, 16 Dec 2026, 04:00 PM.');
        // Locked once confirmed.
        playBookingClick(frame.querySelector('[data-pe-day="2026-12-17"]')!);
        expect(frame.querySelector('[data-pe-day="2026-12-17"]')!.hasAttribute('selected')).toBe(false);
    });
});
