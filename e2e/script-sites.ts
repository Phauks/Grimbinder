import type { Page, Route } from '@playwright/test';
import { outsideSites } from '../src/lib/core/testing/site-source.ts';
import {
	WORKSHOP_OUTSIDE_API,
	type WorkshopOutside
} from '../src/lib/core/workshop/workshop-outside.ts';
import type { ConnectorEntry, ConnectorFile } from '../src/lib/core/connectors/connector-file.ts';

/**
 * Script sites as people have them: connectors in the Library, whose sites answer here (the e2e
 * server asks no other site).
 */
export interface Site {
	item: string;
	file: ConnectorFile;
}

/** BotC Scripts: searched page by page, with votes, numbers and versions. */
export const BOTC: Site = {
	item: outsideSites[0].item,
	file: {
		id: 'connector-botcscripts-com',
		name: 'BotC Scripts',
		reads: 'scripts',
		url: 'https://www.botcscripts.com/api/scripts/',
		fields: { ...outsideSites[0].fields, likes: 'score' },
		search: {
			page: 'page',
			words: 'search',
			author: 'author',
			include: 'include',
			exclude: 'exclude',
			choices: { full: { script_type: 'Full' }, teensyville: { script_type: 'Teensyville' } }
		},
		versions: {
			url: 'https://www.botcscripts.com/api/script_ids/{number}/',
			list: 'versions',
			script: 'https://www.botcscripts.com/api/scripts/{id}/'
		}
	}
};

/** A site read as one list, each script whole. */
export const LISTS: Site = {
	item: 'listsofone1',
	file: {
		id: 'connector-lists',
		name: 'Village Lists',
		reads: 'scripts',
		url: 'https://lists.example.org/scripts.json'
	}
};

/** A site whose list only names its scripts: each is loaded when it is opened. */
export const NAMES: Site = {
	item: 'namesonly12',
	file: {
		id: 'connector-names',
		name: 'Named Scripts',
		reads: 'scripts',
		url: 'https://names.example.org/list.json',
		fields: { id: 'id', page: 'https://names.example.org/s/{id}' },
		open: 'https://names.example.org/s/{id}/script.json'
	}
};

const LIBRARY_KEY = 'grim-games:connectors:library:v1';
let calls = 0;

/** The Library holds these connectors and no others, and Search leaves the Workshop's scripts out. */
export async function haveSites(page: Page, ...sites: Site[]) {
	const list = sites.map(({ item, file }) => ({ item, version: 1, file, on: true }));
	await page.addInitScript(
		({ key, list, once }) => {
			// Once a test, so what the test then changes stays after a reload.
			if (localStorage.getItem(once)) return;
			localStorage.setItem(once, '1');
			localStorage.setItem(key, JSON.stringify(list));
			localStorage.setItem('grim-games:scripts:sources', '[]');
		},
		{ key: LIBRARY_KEY, list, once: `e2e:sites:${++calls}` }
	);
}

/** The Workshop's own connectors and converter say how sites' links read and what a game is called. */
export async function sitesInWorkshop(page: Page) {
	const json: WorkshopOutside = {
		games: [{ id: 'botc', name: 'Clocktower' }],
		sites: [...outsideSites]
	};
	await page.route(`**${WORKSHOP_OUTSIDE_API}`, (route) => route.fulfill({ json }));
}

/** What a site's connector answers, given what the app asked. It is in the Workshop, as real ones are. */
export async function answerSite(
	page: Page,
	{ item }: Site,
	answer: (asked: URLSearchParams, route: Route) => unknown
) {
	await sitesInWorkshop(page);
	const path = new RegExp(`^/api/workshop/items/${item}(/versions/1)?/connector$`);
	await page.route(
		(url) => path.test(url.pathname),
		async (route) => {
			const json = await answer(new URL(route.request().url()).searchParams, route);
			if (json !== undefined) await route.fulfill({ json });
		}
	);
}

/** A list that answers whole, as LISTS and NAMES do. */
export const listOf = (scripts: readonly Partial<ConnectorEntry>[]) => ({
	version: 1,
	scripts: scripts.map((script) => ({ name: '', author: '', ...script })),
	count: scripts.length,
	hasMore: false
});

/** A script on BotC Scripts, with every version's JSON, newest first. */
export interface NumberedScript {
	number: number;
	name: string;
	author?: string;
	type?: 'Full' | 'Teensyville';
	likes?: number;
	versions: Record<string, unknown[]>;
	/** The version a search finds, when it isn't the newest. */
	found?: string;
}

function versionOf(script: NumberedScript, version: string): ConnectorEntry {
	const { number, name, author = 'Trevor', type = 'Full', likes = 5 } = script;
	return {
		number,
		name,
		author,
		type,
		likes,
		version,
		page: `https://www.botcscripts.com/script/${number}/${version}`,
		json: script.versions[version]
	};
}

/** What BotC Scripts answers when these are all it has: every search finds them all. */
export function botcAnswer(asked: URLSearchParams, scripts: readonly NumberedScript[]) {
	if (!asked.has('script')) {
		return listOf(scripts.map((s) => versionOf(s, s.found ?? Object.keys(s.versions)[0])));
	}
	const script = scripts.find((s) => s.number === Number(asked.get('script')));
	if (!script) return { version: 1, versions: [] };
	const versions = Object.keys(script.versions);
	const wanted = asked.get('version');
	const version = wanted === 'latest' ? versions[0] : wanted;
	return { version: 1, versions, ...(version ? { script: versionOf(script, version) } : {}) };
}

/** BotC Scripts is in the Library and has these scripts. */
export async function botcHas(page: Page, ...scripts: NumberedScript[]) {
	await haveSites(page, BOTC);
	await answerSite(page, BOTC, (asked) => botcAnswer(asked, scripts));
}

/** The Village Lists are in the Library and hold these scripts. */
export async function listsHave(page: Page, ...scripts: unknown[][]) {
	await haveSites(page, LISTS);
	await answerSite(page, LISTS, () => listOf(scripts.map(listed)));
}

function listed(json: unknown[]): Partial<ConnectorEntry> {
	const { name, author = '' } = json[0] as { name: string; author?: string };
	return { name, author, json, page: `https://lists.example.org/s/${encodeURIComponent(name)}` };
}
