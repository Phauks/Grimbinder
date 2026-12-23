import { describe, expect, it } from 'vitest';
import { SHARED_KINDS } from '#lib/core/modes/shared-kinds.ts';
import { FILE_GUIDES } from '#lib/core/workshop/file-guide/index.ts';
import { GUIDE_GROUPS, objectGroups } from './groups.ts';
import { kindGuideText } from './kind-guide-text.ts';

describe('the File guide', () => {
	it('lists every kind once', () => {
		expect(GUIDE_GROUPS.flatMap((g) => g.kinds).sort()).toEqual([...SHARED_KINDS].sort());
	});

	it('keeps every object of a kind under one heading for its part of the file', () => {
		for (const kind of SHARED_KINDS) {
			const groups = objectGroups(FILE_GUIDES[kind]);
			expect(groups.flatMap((g) => g.objects)).toHaveLength(FILE_GUIDES[kind].objects.length);
			expect(new Set(groups.map((g) => g.path)).size).toBe(groups.length);
		}
		const game = objectGroups(FILE_GUIDES.game).map((g) => g.path);
		expect(game).toContain('setup.pool');
		expect(game).toContain('rules (night)');
	});

	it('downloads a kind as Markdown or plain text, with every object and the example', () => {
		const md = kindGuideText('sound-pack', 'md');
		expect(md).toMatch(/^# File guide: Sound packs\n/);
		expect(md).toContain('## `sounds`');
		expect(md).toContain('File Types: JSON (.json)\n\nMax File Size: 8 MB');
		expect(md).toContain('```json\n{\n  "kind": "sound-pack"');
		const txt = kindGuideText('sound-pack', 'txt');
		expect(txt).not.toContain('```');
		expect(txt).toContain('moment (text, optional)');
	});
});
