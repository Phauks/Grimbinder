/**
 * Games, game modes and special rules as account documents (Trevor, 2026-12-18: "account sync
 * should sync everything"): what one device sends reads back the same on another, and a file
 * this build can't read, or one that would replace a built-in, is never shown.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import werewolf from '#lib/core/data/ruleset/werewolf.json' with { type: 'json' };
import { GAME_MODE_REVISION } from '#lib/core/modes/guide-fields.ts';
import { electionFileValue } from '#lib/core/modes/election-file.test-support.ts';
import {
	readAnyGameFile,
	readGameFile,
	readGameModeFile,
	readSpecialRuleFile
} from '#lib/core/modes/kept-files.ts';
import { GAME_MODE_FORMAT } from '#lib/core/modes/types.ts';
import { docIdFor } from '#lib/features/account/sync/doc-id.ts';
import { docId, fromBody, items as listed, toBody, type Item } from './game-file-docs.ts';

const frozen = JSON.parse(
	readFileSync(new URL('../../core/modes/kept-files/revision-22.json', import.meta.url), 'utf8')
) as { modes: Record<string, unknown>[]; rules: Record<string, unknown>[] };

function ok<T>(read: ({ ok: true } & T) | { ok: false; issues: string[] }): T {
	if (!read.ok) throw new Error(read.issues.join('\n'));
	return read;
}

const game = ok(
	readGameFile({
		format: GAME_MODE_FORMAT,
		id: 'spies',
		name: 'Spies in Town',
		version: 1,
		sources: [],
		setup: {},
		game: {
			terms: werewolf.terms,
			types: werewolf.types,
			alignments: werewolf.alignments,
			setup: werewolf.setup
		}
	})
).game;
const mode = ok(readGameModeFile({ ...frozen.modes[0], id: 'cloud-buffet' })).mode;
const rule = ok(readSpecialRuleFile({ ...frozen.rules[0], id: 'rain-check' })).rule;

const items: Item[] = [
	{ type: 'game', file: game },
	{ type: 'mode', file: mode },
	{ type: 'rule', file: rule }
];

describe('game files as account documents', () => {
	it.each(items)('a $type reads back as it was sent', (item) => {
		const body = JSON.parse(JSON.stringify(toBody(item)));
		expect(body.file.revision).toBe(GAME_MODE_REVISION);
		expect(fromBody(body, {})).toEqual(item);
	});

	it('reads a game of elections back too, and never one that takes the app’s own id', () => {
		const file = ok(readAnyGameFile(electionFileValue())).game;
		const item: Item = { type: 'game', file };
		expect(fromBody(JSON.parse(JSON.stringify(toBody(item))), {})).toEqual(item);
		expect(fromBody({ type: 'game', file: electionFileValue('avalon') }, {})).toBeUndefined();
	});

	it('carries an item’s own tests, and says so when it has none', () => {
		const tests = { tests: [{ name: 'Three players', steps: [] }] };
		const tested: Item = { ...items[1], tests };
		expect(fromBody(JSON.parse(JSON.stringify(toBody(tested))), {})).toEqual(tested);
		// The account's word wins over this device's: tests removed on another device go here too.
		expect(fromBody(toBody(items[1]), { [mode.id]: tests })).toEqual(items[1]);
		// A device on a build from before tests were synced says nothing, so this one's stay.
		const { type, file } = toBody(items[1]);
		expect(fromBody({ type, file }, { [mode.id]: tests })).toEqual(tested);
	});

	it('lists each kind with the tests kept under its id', () => {
		const tests = { [mode.id]: { tests: [] } };
		expect(listed({ games: [game], modes: [mode], rules: [rule], tests })).toEqual([
			items[0],
			{ ...items[1], tests: { tests: [] } },
			items[2]
		]);
	});

	it('names each document by its kind and the file’s own id', () => {
		expect(items.map(docId)).toEqual(['game-spies', 'mode-cloud-buffet', 'rule-rain-check']);
	});

	it('never shows one it can’t read, or one that would replace a built-in', () => {
		expect(fromBody({ type: 'deck', file: {} }, {})).toBeUndefined();
		expect(fromBody({ type: 'mode', file: { format: 99 } }, {})).toBeUndefined();
		expect(fromBody(null, {})).toBeUndefined();
		const builtIn = {
			...toBody(items[1]),
			file: { ...toBody(items[1]).file, id: frozen.modes[0].id }
		};
		expect(fromBody(builtIn, {})).toBeUndefined();
	});
});

describe('document ids', () => {
	it('keep an id that fits, and hash one that doesn’t, the same way every time', () => {
		expect(docIdFor('mode-', 'short')).toBe('mode-short');
		const long = 'a'.repeat(80);
		expect(docIdFor('mode-', long)).toMatch(/^mode-h-[0-9a-z]+$/);
		expect(docIdFor('mode-', long)).toBe(docIdFor('mode-', long));
		expect(docIdFor('mode-', long)).not.toBe(docIdFor('mode-', `${long}b`));
		expect(docIdFor('mode-', long).length).toBeLessThanOrEqual(64);
	});
});
