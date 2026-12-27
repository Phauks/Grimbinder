/**
 * The `jinxes` blocks in Last Orders' file use only the keys `jinx-rules.ts` documents,
 * and each names one of its jinxes. A jinx is in effect while both characters are on the script
 * (House Exceptions); this checks only the data's shape.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findJinx } from '#lib/core/data/jinxes.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import lastOrders from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import { JINX_RULE_KEYS } from './jinx-read.ts';

const source = readFileSync(new URL('./jinx-rules.ts', import.meta.url), 'utf8');
const data = testGameData();

/** Each character's raw `jinxes` block, as written in the file. */
const blocks = lastOrders.characters.flatMap(({ id: owner, rules }) => {
	const { jinxes } = (rules ?? {}) as { jinxes?: Record<string, Record<string, unknown>> };
	return Object.entries(jinxes ?? {}).map(([partner, rule]) => ({ owner, partner, rule }));
});

describe('jinx rules format (data/jinx-rules.ts)', () => {
	it('documents every key it reads', () => {
		const undocumented = JINX_RULE_KEYS.filter((key) => !source.includes(` * - \`${key}\``));
		expect(undocumented).toEqual([]);
	});

	it('has jinx blocks to check', () => {
		expect(blocks.length).toBeGreaterThan(100);
	});

	it.each(blocks.map((b) => [`${b.owner} with ${b.partner}`, b] as const))(
		'%s uses only documented keys and names one of its jinxes',
		(_, { owner, partner, rule }) => {
			const known: readonly string[] = JINX_RULE_KEYS;
			expect(Object.keys(rule).filter((key) => !known.includes(key))).toEqual([]);
			expect(findJinx(data.jinxes, owner, partner), `${owner} + ${partner}`).toBeDefined();
		}
	);
});
