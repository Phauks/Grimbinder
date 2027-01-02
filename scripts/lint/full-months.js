/**
 * Lint `grim/full-months`: a date has its month in full, "January 8, 2027" (Trevor, 2027-01-02:
 * "use full months in other locations as well"). `intl.date(at)` writes one, or another of the
 * shapes in `src/lib/core/text/dates.ts`, which has the only short months: a chart's and a chat
 * line's, where a full one has no room.
 *
 * Reported: `month` as anything but 'long', and a `dateStyle` of 'medium' or 'short', in a date's
 * options; and `toLocaleDateString()` with no options, which writes the month as a number.
 */

/** @param {any} value the property's value @param {(text: unknown) => boolean} bad */
const says = (value, bad) => value.type === 'Literal' && bad(value.value);

const SHORT_MONTHS = ['short', 'narrow', 'numeric', '2-digit'];
const SHORT_STYLES = ['medium', 'short'];

/** @type {import('eslint').Rule.RuleModule} */
export const fullMonths = {
	meta: {
		type: 'problem',
		docs: { description: 'A date has its month in full.' },
		messages: {
			use: "Write the month in full: intl.date(at), or intl.date(at, 'dayTime') and the other shapes in #lib/core/text/dates.ts."
		},
		schema: []
	},
	create(context) {
		return {
			/** @param {any} node */
			Property(node) {
				const name = node.key.name ?? node.key.value;
				if (
					(name === 'month' && says(node.value, (text) => SHORT_MONTHS.includes(String(text)))) ||
					(name === 'dateStyle' && says(node.value, (text) => SHORT_STYLES.includes(String(text))))
				)
					context.report({ node, messageId: 'use' });
			},
			/** @param {any} node */
			CallExpression(node) {
				if (node.callee.property?.name === 'toLocaleDateString' && node.arguments.length < 2)
					context.report({ node, messageId: 'use' });
			}
		};
	}
};
