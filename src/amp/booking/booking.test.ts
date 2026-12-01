import { describe, it, expect } from 'vitest';
import { toAmpEmail } from '../index';
import type { AmpBookingConfig } from './types';
import { validateAmpBookingConfig } from './bookingValidator';
import { parseAmpBookingConfig, readAmpBookingConfig, readStoredAmpBookingConfig } from './bookingConfig';
import { bookingCss, renderAmpBooking, renderAmpBookingBlock } from './bookingRenderer';
import { bookableDates, endOfNextMonth, longDate, monthsBetween, parseIsoDate } from './dates';

const booking: AmpBookingConfig = {
    action: 'https://example.com/api/book',
    from: '2026-12-14',
    to: '2027-01-15',
    exclude: ['2026-12-25'],
    times: ['02:00 PM', '04:00 PM', '06:00 PM'],
};

function body(html: string): string {
    return html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>'));
}

describe('dates', () => {
    it('reads only real YYYY-MM-DD dates', () => {
        expect(parseIsoDate('2026-12-14')).toBe(Date.UTC(2026, 11, 14));
        for (const bad of ['2026-02-30', '2026-13-01', '14/12/2026', '2026-1-1', '', 20261214]) expect(parseIsoDate(bad)).toBeNull();
    });

    it('lists the bookable dates: in range, on the weekdays, not skipped', () => {
        expect(bookableDates('2026-12-21', '2026-12-28', [1, 2, 3, 4, 5], ['2026-12-25']))
            .toEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-28']);
        expect(longDate('2026-12-14')).toBe('Mon, 14 Dec 2026');
        expect(monthsBetween('2026-12-14', '2027-02-01')).toEqual([{ year: 2026, month: 11 }, { year: 2027, month: 0 }, { year: 2027, month: 1 }]);
    });

    it('ends a new booking at the end of next month, so whole months show', () => {
        expect(endOfNextMonth('2026-11-30')).toBe('2026-12-31');
        expect(endOfNextMonth('2026-12-14')).toBe('2027-01-31');
        expect(endOfNextMonth('2027-01-31')).toBe('2027-02-28');
    });
});

describe('validateAmpBookingConfig', () => {
    it('accepts a booking', () => {
        expect(validateAmpBookingConfig(booking)).toEqual([]);
    });

    it('needs an endpoint, a real date range of at most 92 days and time slots', () => {
        expect(validateAmpBookingConfig({}).map(i => i.path)).toEqual(['action', 'from', 'to', 'times']);
        expect(validateAmpBookingConfig({ ...booking, to: '2026-12-01' })[0].message).toBe('The last date comes before the first.');
        expect(validateAmpBookingConfig({ ...booking, to: '2027-03-31' })[0].message).toBe('The dates can span at most 92 days.');
        expect(validateAmpBookingConfig({ ...booking, from: '2026-02-30' })[0].message).toContain('YYYY-MM-DD');
        expect(validateAmpBookingConfig({ ...booking, action: 'http://example.com/b' })[0].message).toContain('uses http');
    });

    it('checks weekdays and dates to skip, and that a date is left to book', () => {
        expect(validateAmpBookingConfig({ ...booking, weekdays: [] })[0].path).toBe('weekdays');
        expect(validateAmpBookingConfig({ ...booking, weekdays: [7] })[0].path).toBe('weekdays');
        expect(validateAmpBookingConfig({ ...booking, weekdays: [1, 1] })[0].path).toBe('weekdays');
        expect(validateAmpBookingConfig({ ...booking, exclude: ['25 Dec'] })[0].path).toBe('exclude');
        expect(validateAmpBookingConfig({ ...booking, from: '2026-12-19', to: '2026-12-20', weekdays: [1, 2, 3, 4, 5] })[0].message)
            .toBe('No date in the range is on a bookable weekday.');
    });

    it('keeps slot texts safe to compare in expressions', () => {
        const check = (times: unknown) => validateAmpBookingConfig({ ...booking, times }).map(i => i.message);
        expect(check([])).toEqual(['The booking needs 1 to 12 time slots.']);
        expect(check(Array.from({ length: 13 }, (_, i) => `${i}:00`))).toEqual(['The booking needs 1 to 12 time slots.']);
        expect(check(["2 o'clock"])[0]).toContain('must be up to 20 letters');
        expect(check(['2 PM" onclick="x'])[0]).toContain('must be up to 20 letters');
        expect(check(['14.30', '9-10 am', '02:00 PM'])).toEqual([]);
        expect(check(['02:00 PM', '02:00 PM'])).toEqual(['Time "02:00 PM" is listed twice.']);
    });

    it('rejects callbacks and unknown options, and checks the design', () => {
        const issues = validateAmpBookingConfig({ ...booking, onBook: () => {}, askEmail: 'yes', style: { buttonColor: 'red' } });
        expect(issues.map(i => i.path)).toEqual(['onBook', 'askEmail', 'style.buttonColor']);
        expect(issues[0].message).toContain("runs in the recipient's email client");
    });
});

describe('the stored booking block', () => {
    it('stores settings as attributes and reads them back exactly', () => {
        const full: AmpBookingConfig = {
            ...booking, weekdays: [1, 3, 5], askEmail: true, nameLabel: 'Your name', emailLabel: 'Work email',
            dateLabel: 'Pick a day', timeLabel: 'Pick a time', confirmText: 'Book it', successMessage: 'Booked!',
            errorMessage: 'Oops', submittingMessage: 'Booking', fallbackText: 'Book online', fallbackUrl: 'https://example.com/book',
            fallbackLinkText: 'Book', style: { buttonColor: '#7c6cf0' },
        };
        const block = renderAmpBookingBlock(full, document);
        expect(block.getAttribute('data-weekdays')).toBe('1,3,5');
        expect(block.getAttribute('data-times')).toBe('02:00 PM | 04:00 PM | 06:00 PM');
        expect(block.getAttribute('data-exclude')).toBe('2026-12-25');
        expect(readStoredAmpBookingConfig(block)).toEqual(full);
    });

    it('shows only the fallback in the HTML version, and a summary in the editor', () => {
        const block = renderAmpBookingBlock(booking, document);
        expect(block.textContent).toBe('This email lets you book a time right here in an email app that supports interactive email, such as Gmail.');
        expect(block.getAttribute('data-amp-booking-summary')).toBe('AMP booking · 32 dates (14 Dec–15 Jan) · 3 times → example.com/api/book');
    });

    it('reports a hand-edited block with a bad weekday', () => {
        const block = renderAmpBookingBlock(booking, document);
        block.setAttribute('data-weekdays', 'mon,tue');
        const read = readAmpBookingConfig(block);
        expect('issues' in read && read.issues.map(i => i.path)).toEqual(['weekdays']);
    });
});

describe('renderAmpBooking', () => {
    const form = (config: Partial<AmpBookingConfig> = {}) => renderAmpBooking(parseAmpBookingConfig({ ...booking, ...config }), document, 2);

    it('is a form posting name, date and time, locked once booked', () => {
        const f = form();
        expect(f.getAttribute('action-xhr')).toBe('https://example.com/api/book');
        expect(f.getAttribute('class')).toBe('pe-bk-2');
        expect(f.getAttribute('on')).toBe('submit-success:AMP.setState({booking2sent: true})');
        expect(Array.from(f.querySelectorAll('input')).map(i => `${i.type}:${i.name}`)).toEqual(['text:name', 'hidden:date', 'hidden:time']);
        expect(form({ askEmail: true }).querySelector<HTMLInputElement>('input[name="email"]')!.type).toBe('email');
        const [calendar, slots] = Array.from(f.querySelectorAll('amp-selector'));
        expect(calendar.getAttribute('on')).toBe('select:AMP.setState({booking2d: event.targetOption})');
        expect(slots.getAttribute('on')).toBe('select:AMP.setState({booking2t: event.targetOption})');
        expect([calendar, slots].every(s => s.getAttribute('data-amp-bind-disabled') === 'booking2sent == true')).toBe(true);
    });

    it('draws a month per page, only the first shown, with arrows between them', () => {
        const pages = Array.from(form().querySelector('amp-selector')!.children);
        expect(pages).toHaveLength(2);
        expect(pages.map(p => p.hasAttribute('hidden'))).toEqual([false, true]);
        expect(pages[0].getAttribute('data-amp-bind-hidden')).toBe('booking2m != null && booking2m != 0');
        expect(pages[1].getAttribute('data-amp-bind-hidden')).toBe('booking2m != 1');
        expect(pages[0].querySelector('button')!.getAttribute('on')).toBe('tap:AMP.setState({booking2m: 1})');
        expect(pages[0].textContent).toContain('December 2026');
        expect(pages[1].querySelector('button')!.getAttribute('title')).toBe('Previous month');
    });

    it('makes every day bookable by default, weekends and the 31st included', () => {
        const f = form();
        // 33 days from 14 Dec to 15 Jan, less 25 Dec.
        expect(f.querySelectorAll('[option^="20"]')).toHaveLength(32);
        for (const day of ['2026-12-19', '2026-12-20', '2026-12-31']) expect(f.querySelector(`[option="${day}"]`)).not.toBeNull();
    });

    it('lets only bookable days be picked, and starts each month on its weekday', () => {
        const f = form({ weekdays: [1, 2, 3, 4, 5] });
        const days = Array.from(f.querySelectorAll('[option^="20"]')).map(o => o.getAttribute('option'));
        // 25 weekdays from 14 Dec to 15 Jan, less 25 Dec.
        expect(days).toHaveLength(24);
        expect(days).not.toContain('2026-12-25');
        expect(days).not.toContain('2026-12-19');
        const december = f.querySelector('amp-selector')!.children[0].querySelectorAll('div')[1];
        // 1 Dec 2026 is a Tuesday: 7 weekday names, then 2 blanks.
        expect(Array.from(december.children).slice(7, 10).map(c => c.textContent)).toEqual(['', '', '1']);
        expect(f.querySelector('[option="2026-12-14"]')!.getAttribute('title')).toBe('Mon, 14 Dec 2026');
    });

    it('shows the slots once a date is picked, and Confirm beside the picked slot only', () => {
        const f = form();
        const times = f.querySelectorAll('amp-selector')[1].parentElement!;
        expect(times.hasAttribute('hidden')).toBe(true);
        expect(times.getAttribute('data-amp-bind-hidden')).toBe('booking2d == null');
        const confirm = f.querySelector('[option="04:00 PM"]')!.nextElementSibling!;
        expect(confirm.getAttribute('type')).toBe('submit');
        expect(confirm.textContent).toBe('Confirm');
        expect(confirm.getAttribute('data-amp-bind-hidden')).toBe("booking2sent == true || booking2t != '04:00 PM'");
    });

    it('follows the success message with the date and time booked', () => {
        const success = form().querySelector('[submit-success] p')!;
        expect(success.firstChild!.textContent).toBe("You're booked! ");
        expect(success.querySelector('span')!.getAttribute('data-amp-bind-hidden')).toBe("booking2d != '2026-12-14'");
        expect(success.querySelector('span')!.textContent).toBe('Mon, 14 Dec 2026');
    });

    it('keeps the labels out of binding expressions', () => {
        const f = form({ nameLabel: `It's "me"`, successMessage: "'); x('" });
        for (const node of [f, ...Array.from(f.querySelectorAll('*'))]) {
            for (const attr of Array.from(node.attributes)) {
                if (attr.name.startsWith('data-amp-bind-') || attr.name === 'on') expect(attr.value).not.toMatch(/me"|x\(/);
            }
        }
    });

    it('styles days and slots from the stylesheet, so a pick can override them', () => {
        const css = bookingCss(parseAmpBookingConfig({ ...booking, style: { buttonColor: '#7c6cf0' } }), 2);
        expect(css).toContain('.pe-bk-2 .pe-bk-day[selected] { background-color: #7c6cf0; color: #ffffff; outline: none; }');
        expect(css).toContain('.pe-bk-2 .pe-bk-slot[selected] { border-color: #7c6cf0;');
        expect(form().querySelector('.pe-bk-slot')!.getAttribute('style')).not.toMatch(/border:|background/);
    });
});

describe('toAmpEmail with bookings', () => {
    it('converts a booking into valid AMP, with its rules', () => {
        const result = toAmpEmail(`<h2>Book a live demo</h2>${renderAmpBookingBlock(booking, document).outerHTML}`);
        expect(result.issues.filter(i => i.severity === 'error')).toEqual([]);
        expect(result.extensions).toEqual(['amp-bind', 'amp-form', 'amp-selector']);
        expect(result.html).toContain('.pe-bk-1 .pe-bk-day[selected]');
        expect(body(result.html)).not.toContain('play-editor');
    });

    it('reports an invalid booking and keeps its fallback', () => {
        const block = renderAmpBookingBlock(booking, document);
        block.setAttribute('data-times', "2 o'clock");
        const result = toAmpEmail(block.outerHTML);
        expect(result.valid).toBe(false);
        expect(result.issues.find(i => i.code === 'booking-invalid')!.message).toContain('Booking 1: times[0]:');
        expect(body(result.html)).toContain('This email lets you book a time');
    });

    it('does not let hand-written content use the month arrows\' tap action', () => {
        expect(body(toAmpEmail('<button on="tap:AMP.setState({x: 1})">A</button>').html)).not.toContain('on=');
    });
});
