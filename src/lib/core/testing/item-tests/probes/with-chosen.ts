import { filledInfoToken, withChosen } from '#lib/core/rules/night/info-token-characters.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'withChosen',
	about:
		"The info token `tokenId` as `character`'s rules fill it in for `count` characters (`filledInfoToken`), with the `chosen` player's character put in its place (a blank card when `mustBeFalse`).",
	game: false,
	args: {
		character: { kind: 'character' },
		tokenId: { kind: 'text' },
		count: { kind: 'number' },
		chosen: { kind: 'character' },
		mustBeFalse: { kind: 'boolean', optional: true }
	},
	run: (input, { character, tokenId, count, chosen, mustBeFalse }) => {
		const lookup = lookupOf(input);
		const found = lookup.get(character as string);
		const picked = lookup.get(chosen as string);
		if (!found || !picked) throw new Error(`no character "${String(found ? chosen : character)}"`);
		const filled = filledInfoToken(found, tokenId as string, count as number);
		return filled
			? withChosen(filled, picked, (mustBeFalse as boolean | undefined) ?? false)
			: null;
	}
};
