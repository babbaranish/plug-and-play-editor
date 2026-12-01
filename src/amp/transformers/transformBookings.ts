import type { AmpTransformer } from '../types';
import { AMP_BOOKING_CLASS, readAmpBookingConfig } from '../booking/bookingConfig';
import { bookingCss, renderAmpBooking } from '../booking/bookingRenderer';

/**
 * Replaces each booking block with its AMP form, generated from the
 * settings the block stores, and adds its rules (how picked days and slots
 * look) to the stylesheet. The result is final: later passes leave it
 * alone. A block whose settings are invalid keeps its fallback content and
 * each problem is reported as an error.
 */
export const transformBookings: AmpTransformer = (root, ctx) => {
    let index = 0;
    for (const block of Array.from(root.querySelectorAll(`.${AMP_BOOKING_CLASS}`))) {
        index++;
        const read = readAmpBookingConfig(block);
        if ('issues' in read) {
            for (const issue of read.issues) {
                ctx.report('error', 'booking-invalid', `Booking ${index}: ${issue.path ? `${issue.path}: ` : ''}${issue.message}`, block);
            }
            continue;
        }
        const form = renderAmpBooking(read.config, ctx.doc, index);
        block.replaceWith(form);
        ctx.finalize(form);
        ctx.addCss(bookingCss(read.config, index));
    }
};
