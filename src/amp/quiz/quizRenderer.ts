import type { AmpQuizConfig, NormalizedAmpQuizConfig } from './types';
import { AMP_QUIZ_CLASS, AMP_QUIZ_SUMMARY_ATTR, normalizeAmpQuizConfig, writeAmpQuizSettings } from './quizConfig';
import { fontStack } from '../forms/formStyle';
import { endpointLabel } from '../forms/formRenderer';

// Inline styles, as for forms: email clients drop most <style> rules. Every
// value comes from a validated design setting. What changes when a choice is
// picked (its border) can't be inline, since an inline style would beat the
// `[selected]` rule: that is in quizCss.

/** Class of a choice, and of the right one; styled by {@link quizCss}. */
const CHOICE_CLASS = 'pe-qz-choice';
const RIGHT_CLASS = 'pe-qz-right';
const IMAGE_CLASS = 'pe-qz-img';
/** A question's picture is shown in a frame this shape (AMP needs the size up front). */
export const QUIZ_IMAGE_WIDTH = 600;
export const QUIZ_IMAGE_HEIGHT = 200;
/** Letters before the choices: A, B, C… (a question has at most 6). */
const LETTERS = 'ABCDEF';

/** Class of quiz `index`'s card, so its rules apply to it alone. */
export function quizClass(index: number): string {
    return `pe-qz-${index}`;
}

interface QuizCss {
    card: string;
    counter: string;
    prompt: string;
    image: string;
    /** The amp-selector holding the choices: '' for a list, a grid otherwise. */
    choices: string;
    option: string;
    letter: string;
    tick: string;
    cross: string;
    correct: string;
    wrong: string;
    note: string;
    score: string;
    buttonWrap: string;
    button: string;
}

function cssFor(config: NormalizedAmpQuizConfig): QuizCss {
    const style = config.style;
    const font = fontStack(style.fontFamily);
    const fontDecl = font ? `; font-family: ${font}` : '';
    // A grid spaces its choices with `gap` (AMP email allows it; not grid-gap).
    const grid = config.columns > 1;
    const badge = 'display: inline-block; flex: none; width: 28px; height: 28px; line-height: 28px; border-radius: 6px;' +
        ' text-align: center; font-size: 13px; font-weight: bold';
    return {
        card: [
            'box-sizing: border-box', `background-color: ${config.cardColor}`, 'border-radius: 16px', 'padding: 24px 20px', 'text-align: center',
            style.maxWidth > 0 ? `max-width: ${style.maxWidth}px` : '', font ? `font-family: ${font}` : '',
        ].filter(Boolean).join('; '),
        counter: 'margin: 0 0 12px; color: #475569; font-size: 13px; font-weight: bold',
        prompt: `margin: 0 0 16px; color: ${style.labelColor}; font-size: ${style.fieldTextSize + 5}px; line-height: 1.3${style.labelBold ? '; font-weight: bold' : ''}`,
        image: 'display: block; margin: 0 0 16px; border-radius: 8px',
        choices: grid ? `display: grid; grid-template-columns: repeat(${config.columns}, minmax(0, 1fr)); gap: 10px` : '',
        option: `display: flex; align-items: center; gap: 10px; box-sizing: border-box; margin: ${grid ? '0' : '0 0 10px'}; padding: 10px 12px;` +
            ` border-radius: ${style.fieldRadius}px; background-color: ${style.fieldBackground}; text-align: left;` +
            ` font-size: ${style.fieldTextSize}px; line-height: 1.35; cursor: pointer`,
        letter: `${badge}; background-color: #f1f5f9; color: #475569`,
        tick: `${badge}; background-color: ${style.successColor}; color: #ffffff`,
        cross: `${badge}; background-color: ${style.errorColor}; color: #ffffff`,
        correct: `margin: 12px 0 0; color: ${style.successColor}; font-weight: bold`,
        wrong: `margin: 12px 0 0; color: ${style.errorColor}; font-weight: bold`,
        note: 'margin: 4px 0 0; color: #475569',
        score: `margin: 0; color: ${style.labelColor}; font-weight: bold; font-size: ${style.fieldTextSize + 5}px`,
        buttonWrap: `margin: ${style.fieldSpacing + 8}px 0 0; text-align: ${style.buttonAlign}`,
        button: `padding: 10px 28px; background-color: ${style.buttonColor}; color: ${style.buttonTextColor}; border: 0;` +
            ` border-radius: ${style.buttonRadius}px; font-size: ${style.fieldTextSize}px; font-weight: bold; cursor: pointer` +
            `${style.buttonFullWidth ? '; width: 100%' : ''}${fontDecl}`,
    };
}

/**
 * The rules for quiz `index`: a choice's border, and once picked, a ring in
 * the right-answer colour on the right choice or the wrong-answer colour on
 * a wrong one; buttons faded while disabled. Inline styles can't target `[selected]` (what amp-selector
 * sets on the picked choice), so these go in the stylesheet; `toAmpEmail`
 * adds them. Pictures are fitted inside their frame, never cropped.
 */
export function quizCss(config: NormalizedAmpQuizConfig, index: number): string {
    const s = config.style;
    const scope = `.${quizClass(index)}`;
    return [
        `${scope} .${CHOICE_CLASS} { border: 1px solid ${s.fieldBorderColor}; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06); }`,
        `${scope} .${CHOICE_CLASS}[selected] { outline: none; border-color: ${s.errorColor}; box-shadow: 0 0 0 1px ${s.errorColor}; }`,
        `${scope} .${RIGHT_CLASS}[selected] { border-color: ${s.successColor}; box-shadow: 0 0 0 1px ${s.successColor}; }`,
        // Next (and submit) look faded until the question is answered.
        `${scope} button[disabled] { opacity: 0.5; }`,
        config.questions.some(q => q.image) ? `${scope} .${IMAGE_CLASS} img { object-fit: contain; }` : '',
    ].filter(Boolean).join('\n');
}

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, attrs: Record<string, string> = {}, text?: string): HTMLElementTagNameMap[K] {
    const node = doc.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    if (text !== undefined) node.textContent = text;
    return node;
}

/** Any tag, for `amp-selector` and `amp-img`, which the DOM's tag map doesn't know. */
function custom(doc: Document, tag: string, attrs: Record<string, string>): HTMLElement {
    const node = doc.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    return node;
}

export interface RenderAmpQuizOptions {
    /**
     * Adds `data-pe-*` markers describing the quiz's behaviour, so the
     * editor's preview (which runs no AMP) can act it out. Not for sending.
     */
    readonly preview?: boolean;
}

/**
 * The AMP email markup for a quiz: a card showing one question at a time,
 * "Question 1/3" above it. Each question's choices are an `amp-selector`
 * whose pick is kept in amp-bind state (`quiz<index>q<n>`, the number of the
 * choice picked, from 1). Picking one locks the question, swaps the letters
 * for a tick on the right choice and a cross on a wrong one picked, and
 * shows the feedback; the Next button (enabled once answered) moves on
 * through `quiz<index>p`, the page shown. After the last question comes the
 * score. With an endpoint, the quiz is a `<form>` and the score page has the
 * button that posts the answers, the score and the total. No script, no
 * `target`.
 *
 * `index` keeps state names unique when an email has several quizzes. The
 * rules from {@link quizCss} go with it.
 */
export function renderAmpQuiz(config: NormalizedAmpQuizConfig, doc: Document, index = 1, options: RenderAmpQuizOptions = {}): HTMLElement {
    const css = cssFor(config);
    const mark = (node: Element, name: string, value = '') => {
        if (options.preview) node.setAttribute(`data-pe-${name}`, value);
    };
    const state = (q: number) => `quiz${index}q${q + 1}`;
    const page = `quiz${index}p`;
    const count = config.questions.length;
    const all = config.questions.map((_, q) => `${state(q)} != null`).join(' && ');
    const score = config.questions.map((question, q) => `(${state(q)} == '${question.answerIndex + 1}' ? 1 : 0)`).join(' + ');
    // Page 0 shows until Next is first pressed, while the page state is unset.
    const hiddenUnless = (n: number) => (n === 0 ? `${page} != null && ${page} != 0` : `${page} != ${n}`);

    const quiz = config.action
        ? el(doc, 'form', { method: 'post', 'action-xhr': config.action })
        : el(doc, 'div');
    quiz.setAttribute('class', quizClass(index));
    quiz.setAttribute('style', css.card);
    mark(quiz, 'quiz');

    config.questions.forEach((question, q) => {
        const s = state(q);
        const correct = String(question.answerIndex + 1);
        const wrap = el(doc, 'div', { 'data-amp-bind-hidden': hiddenUnless(q) });
        if (q > 0) wrap.setAttribute('hidden', '');
        mark(wrap, 'question', correct);
        mark(wrap, 'page', String(q));
        if (count > 1) wrap.appendChild(el(doc, 'p', { style: css.counter }, `Question ${q + 1}/${count}`));
        wrap.appendChild(el(doc, 'p', { style: css.prompt }, question.question));
        if (question.image) {
            // The preview runs no AMP, so it shows a plain image in the same frame.
            wrap.appendChild(options.preview
                ? el(doc, 'img', {
                    src: question.image, alt: '',
                    style: `${css.image}; width: 100%; aspect-ratio: ${QUIZ_IMAGE_WIDTH} / ${QUIZ_IMAGE_HEIGHT}; object-fit: contain`,
                })
                : custom(doc, 'amp-img', {
                    src: question.image, alt: '', width: String(QUIZ_IMAGE_WIDTH), height: String(QUIZ_IMAGE_HEIGHT),
                    layout: 'responsive', class: IMAGE_CLASS, style: css.image,
                }));
        }

        const selector = custom(doc, 'amp-selector', {
            layout: 'container',
            'data-amp-bind-disabled': `${s} != null`,
            on: `select:AMP.setState({${s}: event.targetOption})`,
        });
        if (css.choices) selector.setAttribute('style', css.choices);
        question.options.forEach((label, i) => {
            const value = String(i + 1);
            const isAnswer = i === question.answerIndex;
            const option = el(doc, 'div', { option: value, class: isAnswer ? `${CHOICE_CLASS} ${RIGHT_CLASS}` : CHOICE_CLASS, style: css.option });
            mark(option, 'option', value);
            // Its letter until answered; then a tick on the right choice, a cross on a wrong one picked.
            const marked = isAnswer ? `${s} == null` : `${s} != '${value}'`;
            const letter = el(doc, 'span', { 'data-amp-bind-hidden': `!(${marked})`, style: css.letter }, LETTERS[i]);
            mark(letter, 'when', isAnswer ? 'unanswered' : 'unchosen');
            const sign = el(doc, 'span', { hidden: '', 'data-amp-bind-hidden': marked, style: isAnswer ? css.tick : css.cross }, isAnswer ? '✓' : '✗');
            mark(sign, 'when', isAnswer ? 'answered' : 'chosen');
            option.append(letter, sign, el(doc, 'span', {}, label));
            selector.appendChild(option);
        });
        wrap.appendChild(selector);

        const right = el(doc, 'p', { hidden: '', 'data-amp-bind-hidden': `${s} != '${correct}'`, style: css.correct }, config.correctMessage);
        mark(right, 'when', 'correct');
        const wrong = el(doc, 'p', { hidden: '', 'data-amp-bind-hidden': `${s} == null || ${s} == '${correct}'`, style: css.wrong },
            `${config.wrongMessage} The answer is ${question.answer}.`);
        mark(wrong, 'when', 'wrong');
        wrap.append(right, wrong);
        if (question.explanation) {
            const note = el(doc, 'p', { hidden: '', 'data-amp-bind-hidden': `${s} == null`, style: css.note }, question.explanation);
            mark(note, 'when', 'answered');
            wrap.appendChild(note);
        }

        const buttonWrap = el(doc, 'div', { style: css.buttonWrap });
        const next = el(doc, 'button', {
            type: 'button', disabled: '', 'data-amp-bind-disabled': `${s} == null`,
            on: `tap:AMP.setState({${page}: ${q + 1}})`, style: css.button,
        }, config.nextText);
        mark(next, 'enable', 'answered');
        mark(next, 'next', String(q + 1));
        buttonWrap.appendChild(next);
        wrap.appendChild(buttonWrap);
        quiz.appendChild(wrap);
    });

    const total = String(count);
    const results = el(doc, 'div', { hidden: '', 'data-amp-bind-hidden': hiddenUnless(count) });
    mark(results, 'page', total);
    const result = el(doc, 'p', { style: css.score }, `${config.scoreText} `);
    const points = el(doc, 'span', { 'data-amp-bind-text': score }, '0');
    mark(points, 'score');
    result.append(points, doc.createTextNode(` / ${total}`));
    results.appendChild(result);
    quiz.appendChild(results);

    if (config.action) {
        config.questions.forEach((_, q) => {
            quiz.appendChild(el(doc, 'input', { type: 'hidden', name: `q${q + 1}`, value: '', 'data-amp-bind-value': `${state(q)} == null ? '' : ${state(q)}` }));
        });
        quiz.appendChild(el(doc, 'input', { type: 'hidden', name: 'score', value: '0', 'data-amp-bind-value': score }));
        quiz.appendChild(el(doc, 'input', { type: 'hidden', name: 'total', value: total }));
        const buttonWrap = el(doc, 'div', { style: css.buttonWrap });
        const button = el(doc, 'button', { type: 'submit', disabled: '', 'data-amp-bind-disabled': `!(${all})`, style: css.button }, config.submitText);
        mark(button, 'enable', 'complete');
        buttonWrap.appendChild(button);
        results.appendChild(buttonWrap);
        const states: [string, string, string][] = [
            ['submitting', config.submittingMessage, '#475569'],
            ['submit-success', config.successMessage, config.style.successColor],
            ['submit-error', config.errorMessage, config.style.errorColor],
        ];
        for (const [attr, text, color] of states) {
            const box = el(doc, 'div', { [attr]: '' });
            box.appendChild(el(doc, 'p', { style: `margin: 12px 0 0; color: ${color}` }, text));
            results.appendChild(box);
        }
    }
    return quiz;
}

/** The one-line summary the editor shows on a quiz block. */
export function quizSummaryOf(config: NormalizedAmpQuizConfig): string {
    const n = config.questions.length;
    const first = config.questions[0].question;
    const lead = first.length > 50 ? `${first.slice(0, 49)}…` : first;
    const recorded = config.action ? ` → ${endpointLabel(config.action)}` : '';
    return `AMP quiz · ${n} question${n === 1 ? '' : 's'} · "${lead}"${recorded}`;
}

/**
 * The block the editor stores for a quiz, in a readable format:
 *
 * ```html
 * <div class="play-editor-amp-quiz" contenteditable="false" data-correct-message="Yes!">
 *   <div data-amp-question="Capital of France?" data-options="London | Paris" data-answer="Paris"></div>
 *   <p>This email has a quiz…</p>
 * </div>
 * ```
 *
 * The content (what recipients of the HTML version see) is just the
 * fallback text and, when given, a link to a web version of the quiz. The
 * AMP converter replaces the whole block with {@link renderAmpQuiz}'s markup.
 */
export function renderAmpQuizBlock(config: AmpQuizConfig, doc: Document): HTMLDivElement {
    const normalized = normalizeAmpQuizConfig(config);
    const block = el(doc, 'div', { class: AMP_QUIZ_CLASS, contenteditable: 'false' });
    const questions = writeAmpQuizSettings(block, config);
    block.setAttribute(AMP_QUIZ_SUMMARY_ATTR, quizSummaryOf(normalized));
    block.setAttribute('style', 'margin: 1em 0');
    block.append(...questions);
    block.appendChild(el(doc, 'p', { style: 'margin: 0 0 8px' }, normalized.fallbackText));
    if (normalized.fallbackUrl) {
        const s = normalized.style;
        const font = fontStack(s.fontFamily);
        const p = el(doc, 'p', { style: 'margin: 0' });
        p.appendChild(el(doc, 'a', {
            href: normalized.fallbackUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
            style: `display: inline-block; padding: 10px 20px; background-color: ${s.buttonColor}; color: ${s.buttonTextColor};` +
                ` border-radius: ${s.buttonRadius}px; text-decoration: none; font-weight: bold${font ? `; font-family: ${font}` : ''}`,
        }, normalized.fallbackLinkText));
        block.appendChild(p);
    }
    return block;
}
