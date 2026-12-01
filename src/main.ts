import {
    Editor,
    FormattingPlugin,
    UndoRedoPlugin,
    ListsPlugin,
    ColorPlugin,
    LinksPlugin,
    MediaPlugin,
    DirectionalityPlugin,
    AlignmentPlugin,
    TablesPlugin,
    AccordionPlugin,
    PageBreakPlugin,
    TocPlugin,
    PasteImagePlugin,
    DragDropImagePlugin,
    BlockReorderPlugin,
    MentionsPlugin,
    CodeBlockPlugin,
    DateTimePlugin,
    EmojiPlugin,
    TokensPlugin,
    PasteCleanupPlugin,
    FontSizePlugin,
    SpacingPlugin,
    ButtonBlockPlugin,
    ImageResizePlugin,
    PreviewPlugin,
    createSidePreviewPlugin,
    SourceCodePlugin,
    FontFamilyPlugin,
    BlockQuotePlugin,
    FindReplacePlugin,
    WordCountPlugin,
    AmpFormPlugin,
    addAmpForm,
    AmpFormConfigError,
    AmpQuizPlugin,
    addAmpQuiz,
    AmpQuizConfigError,
    AmpFeedbackPlugin,
    addAmpFeedback,
    AmpFeedbackConfigError,
    AmpPollPlugin,
    addAmpPoll,
    AmpPollConfigError,
    AmpBookingPlugin,
    addAmpBooking,
    AmpBookingConfigError
} from './index';
import { toAmpEmail } from './amp';
import { openInfoModal } from './core/modal';

const editor = new Editor('#editor', [
    FormattingPlugin,
    UndoRedoPlugin,
    ListsPlugin,
    ColorPlugin,
    DirectionalityPlugin,
    AlignmentPlugin,
    LinksPlugin,
    MediaPlugin,
    TablesPlugin,
    AccordionPlugin,
    PageBreakPlugin,
    TocPlugin,
    PasteImagePlugin,
    DragDropImagePlugin,
    BlockReorderPlugin,
    MentionsPlugin,
    CodeBlockPlugin,
    DateTimePlugin,
    EmojiPlugin,
    TokensPlugin,
    PasteCleanupPlugin,
    FontSizePlugin,
    SpacingPlugin,
    ButtonBlockPlugin,
    ImageResizePlugin,
    PreviewPlugin,
    createSidePreviewPlugin({ ampConverter: (html) => toAmpEmail(html) }),
    SourceCodePlugin,
    FontFamilyPlugin,
    BlockQuotePlugin,
    FindReplacePlugin,
    WordCountPlugin,
    AmpFormPlugin,
    AmpQuizPlugin,
    AmpFeedbackPlugin,
    AmpPollPlugin,
    AmpBookingPlugin
]);

// The AMP form JavaScript API.
document.getElementById('add-amp-form')?.addEventListener('click', () => {
    try {
        // A webinar registration: text, phone and a choice of batch (radio buttons).
        addAmpForm(editor, {
            action: 'https://example.com/api/register',
            method: 'POST',
            fields: [
                // Name and phone side by side (they stack on phones).
                { name: 'name', type: 'text', label: 'Name', placeholder: 'John Doe', required: true, width: 'half' },
                { name: 'phone', type: 'tel', label: 'Phone', required: true, width: 'half' },
                { name: 'batch', type: 'radio', label: 'Choose your batch', required: true, options: ['6:00 PM, Wednesday', '9:00 PM, Thursday', '7:00 PM, Friday'] },
            ],
            submitText: 'Submit',
            successMessage: "You're registered! See you there.",
            errorMessage: 'Something went wrong!',
            fallbackUrl: 'https://example.com/register',
            style: { buttonColor: '#7c6cf0', buttonRadius: 8, fieldRadius: 6, fieldBorderColor: '#4b4b63', maxWidth: 480 },
        });
    } catch (err) {
        if (err instanceof AmpFormConfigError) console.error(err.issues);
        else throw err;
    }
});

// The AMP quiz JavaScript API.
document.getElementById('add-amp-quiz')?.addEventListener('click', () => {
    try {
        // One question at a time on a card, choices two to a row, then the score.
        addAmpQuiz(editor, {
            questions: [
                {
                    question: 'Which of these usually lifts open rates?',
                    options: ['A longer subject line', 'A personalised subject line', 'More images', 'Sending at midnight'],
                    answer: 'A personalised subject line',
                },
                {
                    question: 'What is the full form of AMP?',
                    options: ['Amplified Mobile Pages', 'Accelerated Mobile Pages', 'Application Mobile Pages', 'Android Mobile Pages'],
                    answer: 'Accelerated Mobile Pages',
                    explanation: 'AMP started as a way to make mobile web pages load fast.',
                },
            ],
            columns: 2,
            fallbackUrl: 'https://example.com/quiz',
            style: { buttonColor: '#7c6cf0', buttonAlign: 'center', buttonRadius: 8, fieldRadius: 8, fieldBorderColor: '#e2e8f0', maxWidth: 520 },
        });
    } catch (err) {
        if (err instanceof AmpQuizConfigError) console.error(err.issues);
        else throw err;
    }
});

// The AMP feedback JavaScript API.
document.getElementById('add-amp-feedback')?.addEventListener('click', () => {
    try {
        addAmpFeedback(editor, {
            action: 'https://example.com/api/feedback',
            // A short survey, one send button. Posted as usage, satisfaction, recommend.
            questions: [
                { question: 'How long have you been using our product?', scale: 'text', placeholder: 'e.g. 2 months', name: 'usage' },
                {
                    question: 'Overall, how satisfied are you with our product?', scale: 'choice', name: 'satisfaction',
                    options: ['Very Satisfied', 'Somewhat Satisfied', 'Neutral', 'Somewhat Dissatisfied', 'Very Unsatisfied'],
                },
                { question: 'Would you recommend the product to others?', scale: 'thumbs', name: 'recommend' },
            ],
            comment: false,
            submitText: 'Submit',
            fallbackUrl: 'https://example.com/feedback',
            style: { buttonColor: '#7c6cf0', fieldBackground: '#f1f0fe', fieldBorderColor: '#e4e1fc', buttonRadius: 8, maxWidth: 480 },
        });
    } catch (err) {
        if (err instanceof AmpFeedbackConfigError) console.error(err.issues);
        else throw err;
    }
});

// The AMP poll JavaScript API.
document.getElementById('add-amp-poll')?.addEventListener('click', () => {
    try {
        addAmpPoll(editor, {
            // Answers {"results": [..]} (one percentage per choice) to show the results.
            action: 'https://example.com/api/poll',
            question: 'Which day suits you for the webinar?',
            options: ['Monday', 'Wednesday', 'Friday'],
            // Recipients without AMP vote by link: https://example.com/poll?choice=Monday
            fallbackUrl: 'https://example.com/poll',
        });
    } catch (err) {
        if (err instanceof AmpPollConfigError) console.error(err.issues);
        else throw err;
    }
});

// The AMP booking JavaScript API: "Book a live demo".
document.getElementById('add-amp-booking')?.addEventListener('click', () => {
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const start = new Date();
    // The last day of next month (day 0 of the month after), so whole months show.
    const end = new Date(Date.UTC(start.getFullYear(), start.getMonth() + 2, 0));
    try {
        addAmpBooking(editor, {
            action: 'https://example.com/api/book-demo',
            // Today to the end of next month, every day. Posted as name, date, time.
            from: iso(start),
            to: iso(end),
            times: ['02:00 PM', '04:00 PM', '06:00 PM', '08:00 PM', '10:00 PM'],
            fallbackUrl: 'https://example.com/book-demo',
            style: { buttonColor: '#7c6cf0', fieldBorderColor: '#2f2f3a', maxWidth: 420 },
        });
    } catch (err) {
        if (err instanceof AmpBookingConfigError) console.error(err.issues);
        else throw err;
    }
});

// Just for testing the public api
document.getElementById('get-content')?.addEventListener('click', () => {
    const content = editor.getContent();
    console.log(content);
    openInfoModal(editor, {
        title: 'Editor Content',
        content,
        preformatted: true,
        closeLabel: 'Close',
        theme: {
            submit: {
                background: '#10b981',
                color: '#ffffff',
                fontFamily: 'Georgia, serif',
                fontWeight: '600'
            }
        }
    });
});
