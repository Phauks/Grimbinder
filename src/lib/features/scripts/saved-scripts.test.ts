import { describe, expect, it } from 'vitest';
import { botcScriptSource } from '#lib/core/testing/site-source.ts';
import { loadScriptText, scriptToJson } from '#lib/core/data/index.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import {
	almanacPage,
	describeSource,
	readSavedScript,
	readSource,
	reloadSavedScript,
	SAVED_SCRIPT_VERSION,
	sameScript,
	type SavedScript
} from './saved-scripts.ts';

const data = testGameData();

function record(overrides: Partial<SavedScript> = {}): SavedScript {
	return {
		schemaVersion: SAVED_SCRIPT_VERSION,
		scriptId: 'a',
		name: 'Test',
		json: ['cardcounter', 'pianoplayer', 'apothecary', 'outlaw', 'folkhero'],
		source: { kind: 'paste' },
		addedAt: 1,
		lastUsedAt: 1,
		revision: 1,
		...overrides
	};
}

describe('saved scripts', () => {
	it('reads current records and leaves unreadable or newer ones alone', () => {
		expect(readSavedScript(record())).toEqual(record());
		expect(readSavedScript({ ...record(), schemaVersion: 2 })).toBeUndefined();
		expect(readSavedScript({ scriptId: 'x' })).toBeUndefined();
		expect(readSavedScript(null)).toBeUndefined();
	});

	it('matches the same script whatever its source', () => {
		expect(sameScript(record(), record({ scriptId: 'b', source: { kind: 'share' } }))).toBe(true);
		expect(sameScript(record(), record({ json: ['cardcounter'] }))).toBe(false);
		expect(sameScript(record({ edition: 'tb' }), record({ edition: 'tb', json: [] }))).toBe(true);
		expect(sameScript(record({ edition: 'tb' }), record())).toBe(false);
	});

	it('reloads editions and custom scripts, homebrew included', () => {
		expect(reloadSavedScript(record({ edition: 'bmr' }), data)?.name).toBe('Bad Moon Rising');
		const text = JSON.stringify([
			{ id: '_meta', name: 'Brew' },
			'cardcounter',
			{ id: 'stormwarden', name: 'Storm Warden', team: 'townsfolk', ability: 'Protect.' },
			'outlaw'
		]);
		const loaded = loadScriptText(text, data).script!;
		const again = reloadSavedScript(record({ json: scriptToJson(loaded) }), data);
		expect(again?.name).toBe('Brew');
		expect(again?.characters.map((c) => c.id)).toEqual(['cardcounter', 'stormwarden', 'outlaw']);
		expect(again?.homebrew).toEqual(['stormwarden']);
	});

	it('describes where a script came from', () => {
		expect(describeSource({ kind: 'link', url: 'https://www.example.com/a.json' })).toBe(
			'example.com'
		);
		expect(describeSource(botcScriptSource(1, '1.2.0'))).toBe('BotC Scripts 1.2.0');
		expect(describeSource({ kind: 'file', fileName: 'my.json' })).toBe('my.json');
		const connector = { kind: 'connector', item: 'abc', name: 'Lists' } as const;
		expect(describeSource(connector)).toBe('Lists');
		expect(describeSource({ ...connector, version: '1.2.0' })).toBe('Lists 1.2.0');
	});
});

describe('readSource', () => {
	it('keeps a source it knows, and calls any other script pasted', () => {
		const source = botcScriptSource(1, '1.2.0');
		expect(readSource(source)).toEqual(source);
		expect(readSource({ kind: 'a site no longer built in', scriptId: 1 })).toEqual({
			kind: 'paste'
		});
	});
});

describe('almanacPage', () => {
	it('is the almanac the script names, else a Bloodstar script’s almanac.html', () => {
		const own = 'https://example.com/my-script/almanac';
		expect(almanacPage({ almanac: own }, { kind: 'paste' })).toBe(own);
		expect(almanacPage({ almanac: 'not a link' }, { kind: 'paste' })).toBeUndefined();
		// From the script's own file, so https only (Workshop security review W7).
		expect(
			almanacPage({ almanac: 'http://example.com/almanac' }, { kind: 'paste' })
		).toBeUndefined();
		const bloodstar = 'https://bloodstar.clocktica.com/p/someone/my-edition/almanac.html';
		expect(
			almanacPage(undefined, {
				kind: 'link',
				url: 'https://bloodstar.clocktica.com/p/someone/my-edition/script.json',
				page: bloodstar
			})
		).toBe(bloodstar);
		// The same page, from Bloodstar's connector.
		const connector = {
			kind: 'connector',
			item: 'abc',
			name: 'Bloodstar',
			page: bloodstar
		} as const;
		expect(almanacPage(undefined, connector)).toBe(bloodstar);
		expect(almanacPage({}, botcScriptSource(1, '1'))).toBeUndefined();
	});
});
