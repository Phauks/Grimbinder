import { filledInfoToken } from '#lib/core/rules/night/info-token-characters.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'filledInfoToken',
	about:
		'The info token `tokenId` ("you-are") as `character`\'s step fills it with `count` characters, or null when its rules fill none.',
	game: false,
	args: {
		character: { kind: 'character' },
		tokenId: { kind: 'text' },
		count: { kind: 'number' }
	},
	run: (input, { character, tokenId, count }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		return filledInfoToken(found, tokenId as string, count as number);
	}
};
