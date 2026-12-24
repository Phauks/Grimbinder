/**
 * Each ruleset's version goes up whenever its file changes (Trevor, 2026-12-17: "modes will need
 * to be verified against a version number of the game, in case there are updates"), so a mode
 * written for one version of a game can tell when the game has changed since. The file of each
 * version is pinned here by its hash. A game's categories (Trevor, 2026-12-17: "allow games to be
 * categorized") say where it is listed, not how it plays, so they are left out of the hash and
 * changing them needs no new version. So is `fitsFrom`, which says what older files still fit.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ELECTION_GAMES } from '#lib/core/elections/rules.ts';
import { NIGHT_GAMES } from '#lib/core/one-night/rules.ts';
import { ASK_GAMES } from '#lib/core/word-games/ask-rules.ts';
import { BLUFF_GAMES } from '#lib/core/word-games/bluff-rules.ts';
import { PLACE_GAMES } from '#lib/core/word-games/place-rules.ts';
import { QUICK_GAMES } from '#lib/core/word-games/quick-rules.ts';
import { ROOMS_GAMES } from '#lib/core/two-rooms/rules.ts';
import { WORD_GAMES } from '#lib/core/word-games/rules.ts';
import { ALL_RULESETS } from './index.ts';

/**
 * Each game's file at each version. Changing a ruleset's file fails this test: raise its
 * `version`, then record the new hash here. The `about` and `source` lines are left out: they
 * describe the game to people choosing it, and a mode written for it is unaffected when they
 * change (`source` since 2026-12-22, so hashes of versions before that day include it).
 */
const FILE_HASH: Record<string, Record<number, string>> = {
	botc: {
		1: 'dbda35b875df445f',
		2: '72742e0845dce08c',
		3: 'b412e96bde4e8213',
		4: '10ab7333ff234e51',
		5: 'a82087eadc256401',
		6: 'd19ba2c4714f98ea',
		7: '453209a2d9a1f1de',
		8: '3bfbc14df525c4ff',
		9: '9eb777356e6af725',
		10: 'b2e7cb8e1dc30277',
		11: '6e4ccbdbbdced836',
		12: '604ed07182100c06',
		13: '1c36746d1f0f458e',
		14: '119fa793ca16298a',
		15: '2e31b4fd26539b60'
	},
	mafia: {
		1: 'c8b8eeca4d667638',
		2: '90d035ad43668a64',
		3: 'fb38667267e3a5c9',
		4: '0d41bf4fd2d4b7c9',
		5: '98b023387de16696',
		6: 'b42aff8bf0d3e769'
	},
	werewolf: {
		1: '0321d63db9492992',
		2: '33d35395a5b6cd04',
		3: '886d3ad2f7b66076',
		4: '407ac9f02b57a1e6',
		5: 'fbc5e8a58886ee2b',
		6: '25ead868ffce345d',
		7: 'a18006402adeea0d',
		8: '217a1d977d3c66c4'
	},
	'ultimate-werewolf': {
		1: 'db12839613788bd6',
		2: '5a6e1702810ecdb1',
		3: 'f00b4932b5c71494',
		4: 'babb9361875802a7',
		5: '1477edbe0cdfc29a',
		6: '08aa483959b19787',
		7: 'c38abb121eb598b2',
		8: '0e07372225c01a68',
		9: 'd062977b492abd3e',
		10: '8a04334ac91944e3',
		11: 'cba4ddaeddb4d5b2',
		12: '296d07d9bd30ed08'
	},
	'crooked-council': { 1: '344e12ee6000253c', 2: 'a548c2468e41caf4' },
	'dry-county': { 1: 'ac14badefbddff63', 2: 'ee2feb3c2481dcbb' },
	'one-night': { 1: '6c3760f7b6c73e91', 2: '0c5c703a2c6ab0d3' },
	'cheese-thief': { 1: '2ed343b8998e51b0', 2: '8e0e9694827571e3' },
	imposter: { 1: 'e26971ba4da4d165', 2: '89147254fae2c455' },
	'crossed-wires': { 1: '8f5e9b49679751f9' },
	'fake-artist': { 1: '440985708ce4e92a', 2: 'f7a9aba81afc049c' },
	insider: { 1: '5843b8c2c61fe50f' },
	werewords: { 1: '2c90b6497384886e' },
	spyfall: { 1: 'd399b23fc72f6c9d' },
	'fools-gold': { 1: 'e8ac2990b0a5e804' },
	'heads-up': { 1: 'd205e24dd6717038' },
	'two-rooms': { 1: 'c6a3be61c2c362be' }
};

function fileHash(id: string): string {
	const text = readFileSync(new URL(`./${id}.json`, import.meta.url), 'utf8').replace(
		/^\t"(about|source|categories|fitsFrom)": .*,\n/gm,
		''
	);
	return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

describe('ruleset versions', () => {
	it.each(
		[
			...ALL_RULESETS,
			...ELECTION_GAMES,
			...NIGHT_GAMES,
			...WORD_GAMES,
			...ASK_GAMES,
			...PLACE_GAMES,
			...BLUFF_GAMES,
			...QUICK_GAMES,
			...ROOMS_GAMES
		].map((r) => [r.id, r] as const)
	)('%s goes up a version whenever its file changes', (id, ruleset) => {
		expect(Number.isInteger(ruleset.version) && ruleset.version >= 1).toBe(true);
		expect(FILE_HASH[id]?.[ruleset.version], `${id} version ${ruleset.version}`).toBe(fileHash(id));
	});
});
