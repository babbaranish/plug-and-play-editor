/**
 * Configuration for an AMP email feedback block: one or more questions,
 * each answered its own way (stars, emoji, 1–5 or 1–10 numbers, thumbs,
 * labelled choices, or a short text answer), an optional comment and one
 * send button. Plain, JSON-serialisable data,
 * stored on the block in the editor's HTML.
 *
 * It posts each question's answer under its `name` (default `rating1`,
 * `rating2`, …) and, when asked for, `comment` to `action` as an AMP form.
 * There are no callbacks: the block runs in the recipient's email client,
 * where your JavaScript doesn't.
 */

import type { AmpFormStyle, NormalizedAmpFormStyle } from '../forms/types';

/**
 * - `stars`: ★ 1–5
 * - `emoji`: 😠 🙁 😐 🙂 😍, posted as 1–5
 * - `1-5`: numbered boxes 1–5
 * - `1-10`: numbered boxes 1–10
 * - `thumbs`: 👍 / 👎, posted as 1 / 0
 * - `choice`: your own labelled choices (`options`) as pills, posted as the
 *   text of the one picked, e.g. "Very satisfied"
 * - `text`: a short typed answer (up to 500 characters)
 */
export type AmpFeedbackScale = 'stars' | 'emoji' | '1-5' | '1-10' | 'thumbs' | 'choice' | 'text';

export interface AmpFeedbackQuestion {
    /** The question above the answer, e.g. "How was the delivery?". */
    readonly question: string;
    /** How it is answered. Default `'stars'`. */
    readonly scale?: AmpFeedbackScale;
    /** The choices of a `choice` question: 2–8, each unique, without `|`. Only for `choice`. */
    readonly options?: readonly string[];
    /** Grey hint text in a `text` question's box. Only for `text`. */
    readonly placeholder?: string;
    /** Under the low end of the scale, e.g. "Not likely". Shown for stars, emoji and numbers. */
    readonly lowLabel?: string;
    /** Under the high end of the scale, e.g. "Very likely". Shown for stars, emoji and numbers. */
    readonly highLabel?: string;
    /**
     * The field the answer is posted as. Letters, digits, `_`, `-` and `.`,
     * starting with a letter; unique in the block, and not `comment`.
     * Default `rating1`, `rating2`, … by position.
     */
    readonly name?: string;
    /** Whether it must be answered before sending. Default `true`. */
    readonly required?: boolean;
}

export interface AmpFeedbackConfig {
    /** The https endpoint that receives the feedback. Same rules as a form's. */
    readonly action: string;
    /** 1–10 questions, sent together with one button. */
    readonly questions: readonly AmpFeedbackQuestion[];
    /** Whether to ask for a comment too. Default `true`. */
    readonly comment?: boolean;
    /** Default `'Anything else you would like to tell us?'`. */
    readonly commentLabel?: string;
    readonly commentPlaceholder?: string;
    /** Whether the comment must be filled in. Default `false`. */
    readonly commentRequired?: boolean;
    /** Default `'Send feedback'`. */
    readonly submitText?: string;
    readonly successMessage?: string;
    readonly errorMessage?: string;
    readonly submittingMessage?: string;
    /** What recipients of the HTML version see, and what the editor shows in the block. */
    readonly fallbackText?: string;
    /** Optional web feedback page, linked from the HTML version. Must be http(s). */
    readonly fallbackUrl?: string;
    /** Text of that link. Default `'Give feedback'`. */
    readonly fallbackLinkText?: string;
    /** The same design settings as forms. */
    readonly style?: AmpFormStyle;
}

export interface NormalizedAmpFeedbackQuestion {
    readonly question: string;
    readonly scale: AmpFeedbackScale;
    /** A `choice` question's choices; empty for the rest. */
    readonly options: readonly string[];
    readonly placeholder: string;
    readonly lowLabel: string;
    readonly highLabel: string;
    readonly name: string;
    readonly required: boolean;
}

export interface NormalizedAmpFeedbackConfig {
    readonly action: string;
    readonly questions: readonly NormalizedAmpFeedbackQuestion[];
    readonly comment: boolean;
    readonly commentLabel: string;
    readonly commentPlaceholder: string;
    readonly commentRequired: boolean;
    readonly submitText: string;
    readonly successMessage: string;
    readonly errorMessage: string;
    readonly submittingMessage: string;
    readonly fallbackText: string;
    readonly fallbackUrl: string;
    readonly fallbackLinkText: string;
    readonly style: NormalizedAmpFormStyle;
}

export interface AmpFeedbackConfigIssue {
    /** Where in the config, e.g. `questions[1].scale`. Empty for the config as a whole. */
    readonly path: string;
    readonly message: string;
}
