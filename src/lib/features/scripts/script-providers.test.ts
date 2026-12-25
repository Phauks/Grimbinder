import { describe, expect, it } from 'vitest';
import { botcScriptSource } from '#lib/core/testing/site-source.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { BOTC_SCRIPTS } from '#lib/core/connectors/known-sites.ts';
import {
	isSpecificPage,
	SAVED_SCRIPT_VERSION,
	sourcePage,
	type SavedScript
} from './saved-scripts.ts';
import {
	findSaved,
	localListings,
	matchesSaved,
	recentProvider,
	SCRIPTS_PAGE_PROVIDERS,
	type LocalContext,
	type ScriptListing
} from './script-providers.ts';

const data = testGameData();

function record(overrides: Partial<SavedScript> = {}): SavedScript {
	return {
		schemaVersion: SAVED_SCRIPT_VERSION,
		scriptId: 'a',
		name: 'Test',
		json: [
			{ id: '_meta', name: 'Test' },
			'cardcounter',
			'pianoplayer',
			'apothecary',
			'outlaw',
			'folkhero'
		],
		source: { kind: 'paste' },
		addedAt: 1,
		lastUsedAt: 1,
		revision: 1,
		...overrides
	};
}

function context(recent: SavedScript[]): LocalContext {
	return {
		data,
		recent,
		profile: [],
		describe: (source) => source.kind
	};
}

describe('script providers', () => {
	it('leaves the base three out of the saved rows', () => {
		const tb = record({ scriptId: 'tb', edition: 'tb', json: ['tb'], source: { kind: 'edition' } });
		const listed = localListings(context([tb, record()]), [recentProvider]);
		expect(listed.map((l) => l.row.name)).toEqual(['Test']);
	});

	it('finds the saved record for a row from any source', () => {
		const saved = record();
		const listing: ScriptListing = {
			...localListings(context([saved]), [recentProvider])[0],
			saved: undefined
		};
		expect(findSaved([saved], listing)).toBe(saved);
		expect(findSaved([record({ json: ['cardcounter'] })], listing)).toBeUndefined();
	});

	it('matches a row of a site by script number and version', () => {
		const saved = record({ source: botcScriptSource(42, '1.2.0') });
		const row = (version?: string): ScriptListing => ({
			row: {
				key: 'connector:1',
				source: 'connector',
				name: 'Storm Front',
				author: '',
				kind: 'Full',
				characters: 0,
				note: '',
				entries: [],
				haystack: '',
				number: 42
			},
			target: { kind: 'connector', item: BOTC_SCRIPTS.item, number: 42, version }
		});
		expect(matchesSaved(saved, row('1.2.0'))).toBe(true);
		expect(matchesSaved(saved, row('1.3.0'))).toBe(false);
		expect(matchesSaved(saved, row())).toBe(true);
	});
});

describe('source pages (Trevor, 2026-10-16: every script links to its own source page)', () => {
	const page = 'https://www.botcscripts.com/script/42/1.2.0';

	it('gives a script of a connector its own page, and saves it with the source', () => {
		const json = [
			{ id: '_meta', name: 'Listed' },
			'cardcounter',
			'pianoplayer',
			'apothecary',
			'outlaw',
			'folkhero'
		];
		const scripts = [{ name: 'Listed', author: '', number: 42, version: '1.2.0', page, json }];
		const [listed] = localListings(
			{ ...context([]), connectors: [{ item: 'abc', name: 'Lists', scripts }] },
			SCRIPTS_PAGE_PROVIDERS
		);
		expect(listed.row).toMatchObject({ page, number: 42, sourceName: 'Lists' });
		if (listed.target.kind !== 'json') throw new Error('json target');
		expect(sourcePage(listed.target.source)).toBe(page);
	});

	it('gives a saved script the page it came from', () => {
		const saved = [
			record({ scriptId: 'link', source: { kind: 'link', url: 'https://example.com/s.json' } }),
			record({
				scriptId: 'site',
				json: ['cardcounter', 'outlaw'],
				source: botcScriptSource(42, '1.2.0')
			})
		];
		const listed = localListings(context(saved), [recentProvider]);
		expect(listed.map((l) => l.row.page)).toEqual(['https://example.com/s.json', page]);
	});

	it('has no page for pasted, file and shared scripts, and rejects bare sites', () => {
		expect(sourcePage({ kind: 'paste' })).toBeUndefined();
		expect(sourcePage({ kind: 'edition' })).toBeUndefined();
		expect(sourcePage({ kind: 'file', fileName: 'x.json' })).toBeUndefined();
		expect(sourcePage({ kind: 'share' })).toBeUndefined();
		expect(sourcePage({ kind: 'link', url: 'https://drive.google.com/' })).toBeUndefined();
		expect(isSpecificPage('https://drive.google.com')).toBe(false);
		expect(isSpecificPage('https://docs.google.com/document/d/x/edit')).toBe(true);
	});
});
