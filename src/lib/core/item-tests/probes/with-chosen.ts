import {
	filledInfoToken,
	withChosen,
	type FilledInfoToken
} from '#lib/core/rules/night/info-token-characters.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'withChosen',
	about:
		"The info token `tokenId` as `character`'s rules fill it in for `count` characters (`filledInfoToken`), or the `filled` token given as is, with the `chosen` player's character put in its place (a blank card when `mustBeFalse`).",
	game: false,
	args: {
		character: { kind: 'character', optional: true },
		tokenId: { kind: 'text', optional: true },
		count: { kind: 'number', optional: true },
		filled: { kind: 'any', optional: true },
		chosen: { kind: 'character' },
		mustBeFalse: { kind: 'boolean', optional: true }
	},
	run: (input, { character, tokenId, count, filled, chosen, mustBeFalse }) => {
		const lookup = lookupOf(input);
		const picked = lookup.get(chosen as string);
		if (!picked) throw new Error(`no character "${String(chosen)}"`);
		let token = filled as FilledInfoToken | undefined;
		if (token === undefined) {
			const found = lookup.get(character as string);
			if (!found) throw new Error(`no character "${String(character)}"`);
			token = filledInfoToken(found, tokenId as string, count as number);
		}
		return token ? withChosen(token, picked, (mustBeFalse as boolean | undefined) ?? false) : null;
	}
};
