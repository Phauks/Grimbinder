import { withChosen, type FilledInfoToken } from '#lib/core/rules/night/info-token-characters.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'withChosen',
	about:
		'The info card `filled` (as `filledInfoToken` gives it) with the `chosen` character filled in, or left blank when `mustBeFalse`.',
	game: false,
	args: {
		filled: { kind: 'any' },
		chosen: { kind: 'character' },
		mustBeFalse: { kind: 'boolean', optional: true }
	},
	run: (input, { filled, chosen, mustBeFalse }) => {
		const found = lookupOf(input).get(chosen as string);
		if (!found) throw new Error(`no character "${String(chosen)}"`);
		return withChosen(
			filled as FilledInfoToken,
			found,
			(mustBeFalse as boolean | undefined) ?? false
		);
	}
};
