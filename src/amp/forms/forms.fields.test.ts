/** Phone and radio-button fields in AMP forms (e.g. a webinar registration). */
import { describe, it, expect, afterEach } from 'vitest';
import { toAmpEmail } from '../index';
import type { AmpFormConfig } from './types';
import { validateAmpFormConfig } from './formValidator';
import { formatAmpFormChoices, parseAmpFormChoices, parseAmpFormConfig, readStoredAmpFormConfig } from './formConfig';
import { renderAmpForm, renderAmpFormBlock } from './formRenderer';
import { Editor } from '../../core/Editor';
import { AmpFormPlugin, addAmpForm } from '../../plugins/amp-form';
import { buildPreviewHtml } from '../../plugins/side-preview';

const webinar: AmpFormConfig = {
    action: 'https://example.com/api/register',
    fields: [
        { name: 'name', type: 'text', label: 'Name', placeholder: 'John Doe', required: true },
        { name: 'phone', type: 'tel', label: 'Phone', required: true },
        { name: 'batch', type: 'radio', label: 'Choose your batch', required: true, options: ['6:00 PM, Wednesday', '9:00 PM, Thursday', { label: '7:00 PM, Friday', value: 'fri-7pm' }] },
    ],
    submitText: 'Submit',
};

const editors: Editor[] = [];
afterEach(() => {
    editors.splice(0).forEach(ed => ed.destroy());
    document.body.innerHTML = '';
});

describe('writing choices that contain commas', () => {
    it('separates by | when the text has one, else by commas as before', () => {
        expect(parseAmpFormChoices('Basic, Pro plan = pro')).toEqual(['Basic', { label: 'Pro plan', value: 'pro' }]);
        expect(parseAmpFormChoices('6:00 PM, Wednesday | 9:00 PM, Thursday = thu')).toEqual(['6:00 PM, Wednesday', { label: '9:00 PM, Thursday', value: 'thu' }]);
    });

    it('writes commas unless a choice contains one, so existing forms are stored as they were', () => {
        expect(formatAmpFormChoices(['Basic', { label: 'Pro', value: 'pro' }])).toBe('Basic, Pro = pro');
        expect(formatAmpFormChoices(['Yes, please', 'No'])).toBe('Yes, please | No');
        for (const options of [['A', 'B'], ['A, 1', 'B'], ['A', { label: 'B, 2', value: 'b' }]]) {
            expect(parseAmpFormChoices(formatAmpFormChoices(options))).toEqual(options);
        }
    });
});

describe('validating phone and radio fields', () => {
    it('accepts the webinar registration', () => {
        expect(validateAmpFormConfig(webinar)).toEqual([]);
    });

    it('needs at least two options for radio buttons, and takes options only on select and radio', () => {
        const check = (field: Record<string, unknown>) =>
            validateAmpFormConfig({ action: webinar.action, fields: [{ name: 'f', ...field }] }).map(i => `${i.path}: ${i.message}`);
        expect(check({ type: 'radio', options: ['Only'] })).toEqual(['fields[0].options: A radio field needs at least two options.']);
        expect(check({ type: 'radio' })).toEqual(['fields[0].options: A radio field needs at least two options.']);
        expect(check({ type: 'radio', options: ['A', 'A'] })).toEqual(['fields[0].options[1]: Option value "A" is used twice.']);
        expect(check({ type: 'tel', options: ['A', 'B'] })).toEqual(['fields[0].options: Only select and radio fields take options.']);
        expect(check({ type: 'select', options: ['Only'] })).toEqual([]);
    });
});

describe('rendering phone and radio fields', () => {
    const form = () => renderAmpForm(parseAmpFormConfig(webinar), document, 2);

    it('draws a phone field as a labelled tel input', () => {
        const phone = form().querySelector<HTMLInputElement>('input[name="phone"]')!;
        expect(phone.type).toBe('tel');
        expect(phone.hasAttribute('required')).toBe(true);
        expect(form().querySelector(`label[for="${phone.id}"]`)!.textContent).toBe('Phone');
    });

    it('draws a radio field as a fieldset of labelled radio buttons sharing its name', () => {
        const group = form().querySelector('fieldset')!;
        expect(group.querySelector('legend')!.textContent).toBe('Choose your batch');
        const radios = Array.from(group.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
        expect(radios.map(r => [r.name, r.value, r.hasAttribute('required')])).toEqual([
            ['batch', '6:00 PM, Wednesday', true],
            ['batch', '9:00 PM, Thursday', true],
            ['batch', 'fri-7pm', true],
        ]);
        // Each button is labelled by its own text, and ids are unique.
        expect(radios.map(r => group.querySelector(`label[for="${r.id}"]`)!.textContent)).toEqual(['6:00 PM, Wednesday', '9:00 PM, Thursday', '7:00 PM, Friday']);
        expect(new Set(radios.map(r => r.id)).size).toBe(3);
        expect(radios[0].getAttribute('style')).not.toContain('accent-color');
    });

    it('stores and reads back phone and radio fields', () => {
        expect(readStoredAmpFormConfig(renderAmpFormBlock(webinar, document))).toEqual(webinar);
        const field = renderAmpFormBlock(webinar, document).querySelectorAll('[data-amp-field]')[2];
        // A choice with a comma: separated by | so it reads back whole.
        expect(field.getAttribute('data-options')).toBe('6:00 PM, Wednesday | 9:00 PM, Thursday | 7:00 PM, Friday = fri-7pm');
    });

    it('converts into valid AMP', () => {
        const result = toAmpEmail(renderAmpFormBlock(webinar, document).outerHTML);
        expect(result.issues.filter(i => i.severity === 'error')).toEqual([]);
        expect(result.html).toContain('<fieldset');
        expect(result.html).toContain('type="tel"');
    });
});

describe('phone and radio fields in the editor', () => {
    it('offers Phone and Choice in the dialog, with choices and no placeholder for radio buttons', () => {
        const ta = document.createElement('textarea');
        document.body.appendChild(ta);
        const ed = new Editor(ta, [AmpFormPlugin]);
        editors.push(ed);
        addAmpForm(ed, { action: webinar.action, fields: [{ name: 'name', type: 'text', label: 'Name' }] })!.click();
        const modal = ed.container.querySelector('.play-editor-modal')!;
        const item = modal.querySelector<HTMLElement>('.play-editor-modal-list-item')!;
        const typeSelect = item.querySelector<HTMLSelectElement>('[name="type"]')!;
        expect(Array.from(typeSelect.options).map(o => o.textContent)).toContain('Phone');
        expect(Array.from(typeSelect.options).map(o => o.textContent)).toContain('Choice (radio buttons)');
        const shown = (field: string) => (item.querySelector(`[data-field="${field}"]`) as HTMLElement).style.display !== 'none';
        const set = (name: string, value: string) => {
            const el = item.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
            el.value = value;
            el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
        };
        set('placeholder', 'leftover');
        set('type', 'radio');
        expect([shown('options'), shown('placeholder')]).toEqual([true, false]);
        set('label', 'Choose your batch');
        set('options', 'Wednesday, Thursday');
        modal.querySelector<HTMLButtonElement>('.play-editor-modal-submit')!.click();
        expect(readStoredAmpFormConfig(ed.editorArea.querySelector('.play-editor-amp-form')!)!.fields).toEqual([
            { name: 'choose_your_batch', type: 'radio', label: 'Choose your batch', options: ['Wednesday', 'Thursday'] },
        ]);
    });

    it('draws radio buttons in the AMP preview', () => {
        const html = buildPreviewHtml(renderAmpFormBlock(webinar, document).outerHTML, {}, { version: 'amp' });
        const frame = document.createElement('div');
        frame.innerHTML = html;
        expect(frame.querySelectorAll('input[type="radio"]')).toHaveLength(3);
        expect(frame.querySelector('input[type="tel"]')).not.toBeNull();
    });
});
