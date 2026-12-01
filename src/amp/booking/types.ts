/**
 * Configuration for an AMP email booking block ("Book a live demo"): the
 * reader's name (and optionally email), a calendar of bookable dates, then
 * the time slots of the date picked; picking a slot shows a confirm button
 * beside it. Plain, JSON-serialisable data, stored on the block.
 *
 * Confirming posts `name`, `email` (when asked), `date` (`YYYY-MM-DD`) and
 * `time` (the slot's text) to `action` as an AMP form. There are no
 * callbacks: the block runs in the recipient's email client.
 */

import type { AmpFormStyle, NormalizedAmpFormStyle } from '../forms/types';

export interface AmpBookingConfig {
    /** The https endpoint that receives bookings. Same rules as a form's. */
    readonly action: string;
    /** First bookable date, `YYYY-MM-DD`. */
    readonly from: string;
    /** Last bookable date, `YYYY-MM-DD`; at most 92 days after `from`. */
    readonly to: string;
    /** Bookable weekdays, 0 = Sunday … 6 = Saturday. Default every day. */
    readonly weekdays?: readonly number[];
    /** Dates in the range that can't be booked (holidays), `YYYY-MM-DD`. */
    readonly exclude?: readonly string[];
    /**
     * The time slots offered on every bookable date, e.g. `'02:00 PM'`: 1–12,
     * each unique, up to 20 letters, digits, spaces, `:` `.` or `-`.
     */
    readonly times: readonly string[];
    /** Default `'Name'`. */
    readonly nameLabel?: string;
    /** Ask for an email address too. Default `false`. */
    readonly askEmail?: boolean;
    /** Default `'Email'`. */
    readonly emailLabel?: string;
    /** Default `'Choose your preferred date'`. */
    readonly dateLabel?: string;
    /** Default `'Choose your preferred time'`. */
    readonly timeLabel?: string;
    /** The button beside the picked slot. Default `'Confirm'`. */
    readonly confirmText?: string;
    /** Shown after booking, followed by the date and time booked. Default `'You're booked!'`. */
    readonly successMessage?: string;
    readonly errorMessage?: string;
    readonly submittingMessage?: string;
    /** What recipients of the HTML version see, and what the editor shows in the block. */
    readonly fallbackText?: string;
    /** Optional web booking page, linked from the HTML version. Must be http(s). */
    readonly fallbackUrl?: string;
    /** Text of that link. Default `'Book a time'`. */
    readonly fallbackLinkText?: string;
    /** The same design settings as forms. */
    readonly style?: AmpFormStyle;
}

export interface NormalizedAmpBookingConfig {
    readonly action: string;
    readonly from: string;
    readonly to: string;
    readonly weekdays: readonly number[];
    readonly exclude: readonly string[];
    /** Every bookable date in the range, `YYYY-MM-DD`, in order. */
    readonly dates: readonly string[];
    readonly times: readonly string[];
    readonly nameLabel: string;
    readonly askEmail: boolean;
    readonly emailLabel: string;
    readonly dateLabel: string;
    readonly timeLabel: string;
    readonly confirmText: string;
    readonly successMessage: string;
    readonly errorMessage: string;
    readonly submittingMessage: string;
    readonly fallbackText: string;
    readonly fallbackUrl: string;
    readonly fallbackLinkText: string;
    readonly style: NormalizedAmpFormStyle;
}

export interface AmpBookingConfigIssue {
    /** Where in the config, e.g. `times[1]`. Empty for the config as a whole. */
    readonly path: string;
    readonly message: string;
}
