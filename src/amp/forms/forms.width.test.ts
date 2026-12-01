/** Half-width form fields: two in a row, stacking on narrow screens. */
import { describe, it, expect, afterEach } from 'vitest';
import { toAmpEmail } from '../index';
import type { AmpFormConfig } from './types';
import { validateAmpFormConfig } from './formValidator';
import { parseAmpFormConfig, readStoredAmpFormConfig } from './formConfig';
import { renderAmpForm, renderAmpFormBlock } from './formRenderer';
import { Editor } from '../../core/Editor';
import { AmpFormPlugin, addAmpForm } from '../../plugins/amp-form';

const signup: AmpFormConfig = {
    action: 'https://example.com/api/signup',
    fields: [
        { name: 'first_name', type: 'text', label: 'First name', width: 'half' },
        { name: 'last_name', type: 'text', label: 'Last name', width: 'half' },
        { name: 'email', type: 'email', label: 'Email', required: true },
    ],
};

const editors: Editor[] = [];
afterEach(() => {
    editors.splice(0).forEach(ed => ed.destroy());
    document.body.innerHTML = '';
});

describe('half-width fields', () => {
    it('validates the width', () => {
        expect(validateAmpFormConfig(signup)).toEqual([]);
        const issues = validateAmpFormConfig({ ...signup, fields: [{ name: 'a', type: 'text', width: 'third' }] });
        expect(issues).toEqual([{ path: 'fields[0].width', message: 'width must be full or half.' }]);
    });

    it('stores half as data-width and reads it back', () => {
        const block = renderAmpFormBlock(signup, document);
        expect(block.querySelectorAll('[data-width="half"]')).toHaveLength(2);
        expect(readStoredAmpFormConfig(block)).toEqual(signup);
    });

    it('puts the fields in a wrapping row: halves two to a row, full fields on their own', () => {
        const form = renderAmpForm(parseAmpFormConfig(signup), document);
        const row = form.firstElementChild!;
        expect(row.getAttribute('style')).toBe('display: flex; flex-wrap: wrap; gap: 0 12px');
        const wraps = Array.from(row.children).map(c => c.getAttribute('style')!);
        expect(wraps[0]).toContain('flex: 1 1 calc(50% - 6px); min-width: 200px');
        expect(wraps[1]).toContain('flex: 1 1 calc(50% - 6px); min-width: 200px');
        expect(wraps[2]).toContain('flex: 1 1 100%');
        // The button stays below the fields.
        expect(row.nextElementSibling!.querySelector('button')).not.toBeNull();
    });

    it('leaves a form with only full-width fields as it was', () => {
        const form = renderAmpForm(parseAmpFormConfig({ ...signup, fields: [signup.fields[2]] }), document);
        expect(form.firstElementChild!.querySelector('input[name="email"]')).not.toBeNull();
        expect(form.innerHTML).not.toContain('flex-wrap');
    });

    it('converts into valid AMP', () => {
        expect(toAmpEmail(renderAmpFormBlock(signup, document).outerHTML).issues.filter(i => i.severity === 'error')).toEqual([]);
    });

    it('is set with a checkbox per field in the dialog', () => {
        const ta = document.createElement('textarea');
        document.body.appendChild(ta);
        const ed = new Editor(ta, [AmpFormPlugin]);
        editors.push(ed);
        addAmpForm(ed, signup)!.click();
        const modal = ed.container.querySelector('.play-editor-modal')!;
        const boxes = Array.from(modal.querySelectorAll<HTMLInputElement>('.play-editor-modal-list-item [name="half"]'));
        expect(boxes.map(b => b.checked)).toEqual([true, true, false]);
        boxes[1].checked = false;
        boxes[1].dispatchEvent(new Event('change', { bubbles: true }));
        boxes[2].checked = true;
        boxes[2].dispatchEvent(new Event('change', { bubbles: true }));
        modal.querySelector<HTMLButtonElement>('.play-editor-modal-submit')!.click();
        const fields = readStoredAmpFormConfig(ed.editorArea.querySelector('.play-editor-amp-form')!)!.fields as { width?: string }[];
        expect(fields.map(f => f.width)).toEqual(['half', undefined, 'half']);
    });
});
