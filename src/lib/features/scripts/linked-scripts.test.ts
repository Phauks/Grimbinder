import { beforeAll, describe, expect, it } from 'vitest';
import { botcScriptSource, outsideSites } from '#lib/core/testing/site-source.ts';
import { outside } from '#lib/features/workshop/outside.svelte.ts';
import { isFromLink, linkedLine, linkedScripts, linkedSite } from './linked-scripts.ts';

const BOOZLING = 'https://www.botcscripts.com/script/173';
const DRIVE = 'https://drive.google.com/file/d/contempt-file/view';

beforeAll(() => outside.show({ games: [], sites: [...outsideSites] }));

describe('scripts a collection links to', () => {
	it('know their place in a published collection, for the ones only our server can fetch', () => {
		const scripts = [
			{ name: 'Boozling', link: BOOZLING },
			{ name: 'Contempt', link: DRIVE }
		];
		const from = { item: 'abcdefghij', version: 2 };
		expect(linkedScripts({ scripts }, from)[1]).toEqual({
			...scripts[1],
			from: { ...from, place: 1 }
		});
		expect(linkedScripts({ scripts }, undefined)).toEqual(scripts);
		expect(linkedScripts({}, from)).toEqual([]);
	});

	it('say their site, their author and a note', () => {
		expect(linkedSite(BOOZLING)).toBe('BotC Scripts');
		expect(linkedSite(DRIVE)).toBe('drive.google.com');
		const script = { name: 'Boozling', link: BOOZLING };
		expect(linkedLine({ ...script, author: 'Lau', note: 'Winner' })).toBe('Lau');
		expect(linkedLine(script)).toBe('Unknown author');
	});

	it('are known again by where they came from, whichever version', () => {
		const botc = botcScriptSource(173, '2.0.0');
		expect(isFromLink(botc, BOOZLING)).toBe(true);
		expect(isFromLink(botcScriptSource(17, '2.0.0'), BOOZLING)).toBe(false);
		expect(isFromLink(botc, DRIVE)).toBe(false);
		expect(isFromLink({ kind: 'link', url: DRIVE }, DRIVE)).toBe(true);
		expect(isFromLink({ kind: 'paste' }, DRIVE)).toBe(false);
	});
});
