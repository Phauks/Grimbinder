import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** `grim/full-months` against the real config: a date has its month in full. */
const eslint = new ESLint({ cwd: fileURLToPath(new URL('../../', import.meta.url)) });

async function problems(date: string) {
	const [result] = await eslint.lintText(
		`import { intl } from '#lib/i18n/locale.svelte.ts';\nexport const text = (at: number) => ${date};\n`,
		{ filePath: 'src/lib/features/history/recap.ts' }
	);
	return result.messages.filter((m) => m.ruleId === 'grim/full-months').length;
}

describe('grim/full-months', () => {
	it('reports a short month, a short date style and a date with no options', async () => {
		expect(await problems(`intl.date(at, { day: 'numeric', month: 'short' })`)).toBe(1);
		expect(await problems(`intl.date(at, { dateStyle: 'medium', timeStyle: 'short' })`)).toBe(1);
		expect(await problems(`new Date(at).toLocaleDateString()`)).toBe(1);
	}, 60_000);

	it('allows a full month, a time and the shapes', async () => {
		expect(await problems(`intl.date(at, { weekday: 'long', month: 'long' })`)).toBe(0);
		expect(await problems(`intl.date(at, { timeStyle: 'short' })`)).toBe(0);
		expect(await problems(`intl.date(at, 'dayTime')`)).toBe(0);
	}, 60_000);
});
