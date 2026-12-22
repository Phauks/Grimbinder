import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Line spacing and Bolder text (Settings > Text) reach running text only through
 * `--line-spacing` and `--text-weight`, so a component that sets its own must build on them.
 */
const SRC = join(import.meta.dirname, '../../..');

/** Words on a token, a board chip, a small tile or paper, whose room is fixed. */
const FIXED_ROOM = [
	'BoardReminder.svelte',
	'BuilderOutput.svelte',
	'FontPreview.svelte',
	'FontSelect.svelte',
	'GenericGuessToken.svelte',
	'InfoTokenTile.svelte',
	'QrCode.svelte',
	'ReminderToken.svelte',
	'RoomMapLayer.svelte',
	'ScriptPrintSheet.svelte',
	'SeatDisc.svelte',
	'SettingFrame.svelte'
];

/** Written in pull requests open beside this one (PR 1920 and PR 1928); the next font change moves them. */
const OPEN_ELSEWHERE_TODO = ['RailTabs.svelte', 'TalkMark.svelte', 'TalksSection.svelte'];
const LEFT_OUT = [...FIXED_ROOM, ...OPEN_ELSEWHERE_TODO];

const files = (readdirSync(SRC, { recursive: true }) as string[])
	.filter((file) => /\.(svelte|css)$/.test(file) && !LEFT_OUT.some((name) => file.endsWith(name)))
	.map((file) => [file, readFileSync(join(SRC, file), 'utf8')] as const);

describe('reading settings', () => {
	it('scales every line height running text uses (1.2 to 1.6)', () => {
		const fixed = files.filter(([, text]) => /line-height:\s*1\.[2-6]\d*;/.test(text));
		expect(fixed.map(([file]) => file)).toEqual([]);
	});

	it('sets every plain weight', () => {
		const fixed = files.filter(([, text]) => /font-weight:\s*(400|normal);/.test(text));
		expect(fixed.map(([file]) => file)).toEqual([]);
	});
});
