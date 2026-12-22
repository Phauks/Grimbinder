/**
 * Each ruleset's version goes up whenever its file changes (Trevor, 2026-12-17: "modes will need
 * to be verified against a version number of the game, in case there are updates"), so a mode
 * written for one version of a game can tell when the game has changed since. The file of each
 * version is pinned here by its hash. A game's categories (Trevor, 2026-12-17: "allow games to be
 * categorized") say where it is listed, not how it plays, so they are left out of the hash and
 * changing them needs no new version.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ELECTION_GAMES } from '#lib/core/elections/rules.ts';
import { ALL_RULESETS } from './index.ts';

/**
 * Each game's file at each version. Changing a ruleset's file fails this test: raise its
 * `version`, then record the new hash here. The `about` line is left out: it summarises the
 * game for people choosing it, and a mode written for the game is unaffected when it changes.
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
		9: 'e3657577a482816c',
		10: '904d4eb3819f97de'
	},
	mafia: {
		1: 'c8b8eeca4d667638',
		2: '90d035ad43668a64',
		3: '501474b7ee695115',
		4: 'a153178cd989a8ab'
	},
	werewolf: {
		1: '0321d63db9492992',
		2: '33d35395a5b6cd04',
		3: '886d3ad2f7b66076',
		4: '407ac9f02b57a1e6',
		5: '74234b2542862d83',
		6: '6eb175d826ed7fd3'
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
		9: '41d6a4c3a01256e9',
		10: 'f4c1c9429788eb72',
		11: '44cb6f844501cc24'
	},
	'secret-hitler': { 1: '61d27326b4be42b4' },
	avalon: { 1: '2475b094473a3326' }
};

function fileHash(id: string): string {
	const text = readFileSync(new URL(`./${id}.json`, import.meta.url), 'utf8').replace(
		/^\t"(about|categories)": .*,\n/gm,
		''
	);
	return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

describe('ruleset versions', () => {
	it.each([...ALL_RULESETS, ...ELECTION_GAMES].map((r) => [r.id, r] as const))(
		'%s goes up a version whenever its file changes',
		(id, ruleset) => {
			expect(Number.isInteger(ruleset.version) && ruleset.version >= 1).toBe(true);
			expect(FILE_HASH[id]?.[ruleset.version], `${id} version ${ruleset.version}`).toBe(
				fileHash(id)
			);
		}
	);
});
