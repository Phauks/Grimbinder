import { describe, expect, it } from 'vitest';
import { ELECTION_GUIDE, GUIDE_SECTIONS } from '#lib/core/modes/format-guide.ts';
import { guideText } from './guide-export.ts';

describe('guideText', () => {
	// Trevor, 2026-10-18: the guide downloads as a .md or .txt file.
	it('writes every part as Markdown, with its fields as a table and the examples as JSON', () => {
		const md = guideText('md');
		expect(md).toMatch(/^# File guide\n/);
		for (const p of GUIDE_SECTIONS) expect(md).toContain(`(\`${p.part}\`)`);
		for (const o of ELECTION_GUIDE) expect(md).toContain(`### \`${o.path}\``);
		expect(md).toContain('| Field | Type | Required | About |');
		expect(md).toContain('```json\n{\n  "revision": ');
	});

	it('writes the same guide as plain text, with no Markdown marks', () => {
		const txt = guideText('txt');
		expect(txt).toMatch(/^File guide\n=+\n/);
		for (const p of GUIDE_SECTIONS) expect(txt).toContain(`(${p.part})`);
		expect(txt).not.toContain('```');
		expect(txt).not.toContain('| --- |');
	});
});
