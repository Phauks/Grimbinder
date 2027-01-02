import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { expect, it } from 'vitest';
import { MAX_TABLE_PICTURES } from '../src/lib/core/sync/room-table.ts';

interface Limits {
	ratelimits: { name: string; simple: { limit: number } }[];
}

// The e2e server has no limits (`SHARE_LIMITS`), so nothing else notices a table too large for this.
it('lets a device upload a whole table within a minute', () => {
	const text = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
	const { config } = ts.parseConfigFileTextToJson('wrangler.jsonc', text) as {
		config: Limits & { previews: Limits };
	};
	for (const { ratelimits } of [config, config.previews]) {
		const uploads = ratelimits.find(({ name }) => name === 'TABLE_PICTURES');
		// The table itself is one more.
		expect(uploads?.simple.limit).toBeGreaterThan(MAX_TABLE_PICTURES);
	}
});
