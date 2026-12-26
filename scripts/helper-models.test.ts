import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { expect, it } from 'vitest';

// The Helper answered nobody from 2026-12-24 to 25: the binding went with the captions that shared
// it, and every other test gives the Worker a made-up one.
it('gives the Helper its models on the live site and on test builds', () => {
	const text = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
	const { config } = ts.parseConfigFileTextToJson('wrangler.jsonc', text) as {
		config: { ai?: object; previews?: { ai?: object } };
	};
	expect(config.ai).toEqual({ binding: 'AI' });
	expect(config.previews?.ai).toEqual({ binding: 'AI' });
});
