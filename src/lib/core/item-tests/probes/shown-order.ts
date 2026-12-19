import { shownOrder, type FilledInfoToken } from '#lib/core/rules/night/info-token-characters.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'shownOrder',
	about:
		'The order the characters `ids` are shown in on the info card `filled` (as `filledInfoToken` or `withChosen` gives it).',
	game: false,
	args: { filled: { kind: 'any' }, ids: { kind: 'characters' } },
	run: (input, { filled, ids }) => {
		const lookup = lookupOf(input);
		return shownOrder(filled as FilledInfoToken, ids as string[], (id) => lookup.get(id)?.type);
	}
};
