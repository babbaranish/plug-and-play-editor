/**
 * Feedback blocks as surveys: labelled choices (pills) and text answers
 * beside the rating scales, and the stylesheet rules for a picked choice.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { toAmpEmail } from '../index';
import type { AmpTransformer } from '../types';
import type { AmpFeedbackConfig } from './types';
import { validateAmpFeedbackConfig } from './feedbackValidator';
import { parseAmpFeedbackConfig, readStoredAmpFeedbackConfig } from './feedbackConfig';
import { feedbackCss, renderAmpFeedback, renderAmpFeedbackBlock } from './feedbackRenderer';
import { Editor } from '../../core/Editor';
import { AmpFeedbackPlugin, addAmpFeedback } from '../../plugins/amp-feedback';
import { buildPreviewHtml, playFeedbackClick } from '../../plugins/side-preview';

const SATISFACTION = ['Very Satisfied', 'Somewhat Satisfied', 'Neutral', 'Somewhat Dissatisfied', 'Very Unsatisfied'];

const survey: AmpFeedbackConfig = {
    action: 'https://example.com/api/feedback',
    questions: [
        { question: 'How long have you been using our product?', scale: 'text', placeholder: 'e.g. 2 months', name: 'usage' },
        { question: 'Overall, how satisfied are you with our product?', scale: 'choice', options: SATISFACTION, name: 'satisfaction' },
        { question: 'Would you recommend the product to others?', scale: 'thumbs', name: 'recommend' },
    ],
    comment: false,
    submitText: 'Submit',
};

const editors: Editor[] = [];
afterEach(() => {
    editors.splice(0).forEach(ed => ed.destroy());
    document.body.innerHTML = '';
});

function body(html: string): string {
    return html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>'));
}

describe('validating choice and text questions', () => {
    it('accepts the survey', () => {
        expect(validateAmpFeedbackConfig(survey)).toEqual([]);
    });

    it('needs 2–8 unique choices without "|" for a choice question', () => {
        const check = (options: unknown) =>
            validateAmpFeedbackConfig({ ...survey, questions: [{ question: 'Q', scale: 'choice', options }] }).map(i => `${i.path}: ${i.message}`);
        expect(check(undefined)).toEqual(['questions[0].options: A choice question needs 2 to 8 choices.']);
        expect(check(['Only'])).toEqual(['questions[0].options: A choice question needs 2 to 8 choices.']);
        expect(check(Array.from({ length: 9 }, (_, i) => `C${i}`))).toHaveLength(1);
        expect(check(['A', 'A', 'B|C', ' '])).toEqual([
            'questions[0].options[1]: Choice "A" is listed twice.',
            'questions[0].options[2]: Choice "B|C" can\'t contain "|".',
            'questions[0].options[3]: A choice needs text.',
        ]);
    });

    it('takes choices only on a choice question and a placeholder only on a text question', () => {
        const issues = validateAmpFeedbackConfig({
            ...survey,
            questions: [{ question: 'Q', scale: 'stars', options: ['A', 'B'], placeholder: 'hint' }, { question: 'R', scale: 'text', placeholder: '' }],
        });
        expect(issues.map(i => `${i.path}: ${i.message}`)).toEqual([
            'questions[0].options: Only a choice question takes choices.',
            'questions[0].placeholder: Only a text question takes a placeholder.',
            'questions[1].placeholder: placeholder must be non-empty text.',
        ]);
    });
});

describe('storing choice and text questions', () => {
    it('reads back exactly what was written, choices joined by |', () => {
        const block = renderAmpFeedbackBlock(survey, document);
        const [usage, satisfaction] = Array.from(block.querySelectorAll('[data-amp-rating]'));
        expect(usage.outerHTML).toBe('<div data-amp-rating="How long have you been using our product?" data-scale="text" data-placeholder="e.g. 2 months" data-name="usage"></div>');
        expect(satisfaction.getAttribute('data-options')).toBe(SATISFACTION.join(' | '));
        expect(readStoredAmpFeedbackConfig(block)).toEqual(survey);
    });
});

describe('rendering choice and text questions', () => {
    const form = () => renderAmpFeedback(parseAmpFeedbackConfig(survey), document, 3);

    it('draws a text question as a labelled input posting under its name', () => {
        const input = form().querySelector<HTMLInputElement>('input[type="text"]')!;
        expect(input.name).toBe('usage');
        expect(input.getAttribute('placeholder')).toBe('e.g. 2 months');
        expect(input.getAttribute('maxlength')).toBe('500');
        // Required by default: the form checks it, not the button.
        expect(input.hasAttribute('required')).toBe(true);
        expect(form().querySelector(`label[for="${input.id}"]`)!.textContent).toBe('How long have you been using our product?');
    });

    it('draws a choice question as pills whose values are their text', () => {
        const pills = Array.from(form().querySelectorAll('amp-selector')[0].querySelectorAll('[option]'));
        expect(pills.map(p => p.getAttribute('option'))).toEqual(SATISFACTION);
        expect(pills.map(p => p.textContent)).toEqual(SATISFACTION);
        expect(pills[0].getAttribute('class')).toBe('pe-fb-choice pe-fb-pill');
        // Its colours are in the stylesheet, where the picked rule can override them.
        expect(pills[0].getAttribute('style')).not.toMatch(/background|border:/);
    });

    it('posts picks from state and text answers by themselves, and only picks gate the button', () => {
        const f = form();
        expect(f.getAttribute('class')).toBe('pe-fb-3');
        expect(Array.from(f.querySelectorAll('input[type="hidden"]')).map(i => i.getAttribute('name'))).toEqual(['satisfaction', 'recommend']);
        expect(f.querySelector('button')!.getAttribute('data-amp-bind-disabled')).toBe('!(feedback3q2 != null && feedback3q3 != null)');
    });

    it('keeps user text out of binding expressions', () => {
        const tricky = renderAmpFeedback(parseAmpFeedbackConfig({
            ...survey, questions: [{ question: 'Q', scale: 'choice', options: [`It's "fine"`, `x' + y + '`] }],
        }), document);
        for (const node of [tricky, ...Array.from(tricky.querySelectorAll('*'))]) {
            for (const attr of Array.from(node.attributes)) {
                if (attr.name.startsWith('data-amp-bind-') || attr.name === 'on') expect(attr.value).not.toMatch(/fine|y \+/);
            }
        }
        expect(tricky.querySelector('[option]')!.getAttribute('option')).toBe(`It's "fine"`);
    });

    it('shows end labels only on stars, emoji and numbers', () => {
        const labelled = (scale: 'choice' | 'stars') => renderAmpFeedback(parseAmpFeedbackConfig({
            ...survey,
            questions: [{ question: 'Q', scale, lowLabel: 'Low', highLabel: 'High', ...(scale === 'choice' ? { options: ['A', 'B'] } : {}) }],
        }), document).textContent;
        expect(labelled('stars')).toContain('LowHigh');
        expect(labelled('choice')).not.toContain('Low');
    });
});

describe('feedbackCss', () => {
    it('styles the picked choice of this block only: a ring, and filled pills', () => {
        const css = feedbackCss(parseAmpFeedbackConfig({ ...survey, style: { buttonColor: '#7c6cf0', fieldBackground: '#ecebfd' } }), 2);
        expect(css.split('\n')).toEqual([
            '.pe-fb-2 .pe-fb-choice[selected] { outline: none; border-color: #7c6cf0; box-shadow: 0 0 0 2px #7c6cf0; }',
            '.pe-fb-2 .pe-fb-pill { border: 1px solid #cbd5e1; background-color: #ecebfd; color: #1f2937; }',
            '.pe-fb-2 .pe-fb-pill[selected] { background-color: #7c6cf0; color: #ffffff; }',
        ]);
    });

    it('has no rules for stars and text, which need none', () => {
        expect(feedbackCss(parseAmpFeedbackConfig({ ...survey, questions: [{ question: 'Q' }, { question: 'R', scale: 'text' }] }), 1)).toBe('');
        expect(feedbackCss(parseAmpFeedbackConfig({ ...survey, questions: [{ question: 'Q', scale: 'emoji' }] }), 1)).not.toContain('pe-fb-pill');
    });
});

describe('toAmpEmail and the rules blocks add', () => {
    it('puts each block\'s rules in the stylesheet, after the host\'s CSS, counted toward the limit', () => {
        const block = renderAmpFeedbackBlock(survey, document).outerHTML;
        const result = toAmpEmail(block + block, { css: 'p { margin: 0; }' });
        expect(result.issues.filter(i => i.severity === 'error')).toEqual([]);
        const stylesheet = /<style amp-custom>([\s\S]*?)<\/style>/.exec(result.html)![1];
        expect(stylesheet.startsWith('p { margin: 0; }\n')).toBe(true);
        expect(stylesheet).toContain('.pe-fb-1 .pe-fb-pill[selected]');
        expect(stylesheet).toContain('.pe-fb-2 .pe-fb-pill[selected]');
        expect(result.css.stylesheetBytes).toBe(new TextEncoder().encode(stylesheet).length);
        expect(body(result.html)).toContain('class="pe-fb-1"');
    });

    it('keeps a rule added twice once, and checks added rules like the rest', () => {
        const twice: AmpTransformer = (_root, ctx) => {
            ctx.addCss('.x { color: red; }');
            ctx.addCss('  .x { color: red; }  ');
        };
        expect(toAmpEmail('<p>a</p>', { transformers: [twice] }).html.match(/\.x \{ color: red; \}/g)).toHaveLength(1);
        const important: AmpTransformer = (_root, ctx) => ctx.addCss('.y { color: red !important; }');
        expect(toAmpEmail('<p>a</p>', { transformers: [important] }).issues.map(i => i.code)).toContain('css-important');
    });

    it('adds no stylesheet when no block needs one', () => {
        expect(toAmpEmail('<p>a</p>').html).not.toContain('amp-custom');
    });
});

describe('the survey in the editor and its preview', () => {
    it('draws pills and text in the AMP preview, with the block\'s rules, and picks as amp-selector does', () => {
        const frame = document.createElement('div');
        frame.innerHTML = buildPreviewHtml(renderAmpFeedbackBlock(survey, document).outerHTML, {}, { version: 'amp' });
        document.body.appendChild(frame);
        expect(frame.querySelector('style')!.textContent).toContain('.pe-fb-1 .pe-fb-pill[selected]');
        const pills = Array.from(frame.querySelectorAll<HTMLElement>('.pe-fb-pill'));
        const button = frame.querySelector('button')!;
        playFeedbackClick(pills[0]);
        playFeedbackClick(pills[2]);
        expect(pills.map(p => p.hasAttribute('selected'))).toEqual([false, false, true, false, false]);
        // The text question is required but checked by the form, so only the thumbs are left.
        expect(button.disabled).toBe(true);
        playFeedbackClick(frame.querySelector('[data-pe-scale="thumbs"] [data-pe-rating="1"]')!);
        expect(button.disabled).toBe(false);
    });

    it('offers choice and text in the dialog, with the right fields for each', () => {
        const ta = document.createElement('textarea');
        document.body.appendChild(ta);
        const ed = new Editor(ta, [AmpFeedbackPlugin]);
        editors.push(ed);
        addAmpFeedback(ed, { action: 'https://example.com/f', questions: [{ question: 'A' }, { question: 'B' }] })!.click();
        const modal = ed.container.querySelector('.play-editor-modal')!;
        const items = Array.from(modal.querySelectorAll<HTMLElement>('.play-editor-modal-list-item'));
        const set = (root: Element, name: string, value: string) => {
            const el = root.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
            el.value = value;
            el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
        };
        const shown = (root: Element, field: string) => (root.querySelector(`[data-field="${field}"]`) as HTMLElement).style.display !== 'none';

        set(items[0], 'scale', 'choice');
        expect([shown(items[0], 'options'), shown(items[0], 'placeholder'), shown(items[0], 'lowLabel')]).toEqual([true, false, false]);
        set(items[0], 'options', 'Yes, often | Sometimes | Never');
        set(items[1], 'scale', 'text');
        expect([shown(items[1], 'options'), shown(items[1], 'placeholder'), shown(items[1], 'lowLabel')]).toEqual([false, true, false]);
        set(items[1], 'placeholder', 'e.g. 2 months');
        modal.querySelector<HTMLButtonElement>('.play-editor-modal-submit')!.click();

        expect(readStoredAmpFeedbackConfig(ed.editorArea.querySelector('.play-editor-amp-feedback')!).questions).toEqual([
            { question: 'A', scale: 'choice', options: ['Yes, often', 'Sometimes', 'Never'] },
            { question: 'B', scale: 'text', placeholder: 'e.g. 2 months' },
        ]);
    });
});
