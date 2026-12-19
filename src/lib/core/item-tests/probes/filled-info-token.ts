import { filledInfoToken } from '#lib/core/rules/night/info-token-characters.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'filledInfoToken',
	about:
		"The characters `character`'s rules fill in on the info token `tokenId` when it shows `count` of them: { characterIds, upTo, ... }; null when its rules fill in none.",
	game: false,
	args: {
		character: { kind: 'character' },
		tokenId: { kind: 'text' },
		count: { kind: 'number' },
		prepValues: { kind: 'any', optional: true }
	},
	run: (input, { character, tokenId, count, prepValues }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		return filledInfoToken(
			found,
			tokenId as string,
			count as number,
			prepValues as Record<string, string> | undefined
		);
	}
};
