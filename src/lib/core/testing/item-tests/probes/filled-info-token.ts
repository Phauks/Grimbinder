import { filledInfoToken } from '#lib/core/rules/night/info-token-characters.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'filledInfoToken',
	about:
		"`character`'s info token `tokenId` filled in for `count` characters, or null when it has none.",
	game: false,
	args: { character: { kind: 'character' }, tokenId: { kind: 'text' }, count: { kind: 'number' } },
	run: (input, { character, tokenId, count }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		return filledInfoToken(found, tokenId as string, count as number);
	}
};
