import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';
import { movedPage, MOVED_PAGES } from './moved-pages.ts';
import { menuGroups } from './nav.ts';
import { PAGE_NAMES } from './page-names.ts';

/** Pages at a fixed address whose heading isn't a name of their own, and why. */
const NAMED_BY_WHAT_IT_SHOWS: Record<string, string> = {
	'/': 'the landing page, under the app’s own logo',
	'/play': 'the script it shows',
	'/import-table': 'the table it opens',
	'/game-designer/cards': 'the deck it edits',
	'/stream': 'what viewers of a stream see, with no heading of the app’s',
	'/settings': 'opens the Settings dialog over Home',
	'/settings/notifications': 'opens the Settings dialog over Home'
};

/** A route under src/routes with a page, as SvelteKit writes it, e.g. `/towns/[groupId]/draw`. */
function routes(dir = 'src/routes'): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return routes(path);
		if (entry.name !== '+page.svelte') return [];
		return ['/' + relative('src/routes', dir).split(sep).join('/')];
	});
}

/** A name as an address spells it: "OBS Studio" is `obs-studio`. */
const slug = (name: string) => name.toLowerCase().split(/\s+/).join('-');

const fixed = routes().filter((route) => !route.includes('['));

describe('page names', () => {
	it('spells each page’s address as its name', () => {
		const apart = Object.entries(PAGE_NAMES)
			.map(([path, key]) => ({ path, name: en[key], wanted: slug(en[key] as string) }))
			.filter(({ path, wanted }) => path.split('/').at(-1) !== wanted);
		expect(apart, 'move the page (moved-pages.ts) or reword its name').toEqual([]);
	});

	it('names every page that has a fixed address', () => {
		const unnamed = fixed.filter(
			(route) => !(route in PAGE_NAMES) && !(route in NAMED_BY_WHAT_IT_SHOWS)
		);
		expect(unnamed, 'add the new page to page-names.ts').toEqual([]);
		const gone = [...Object.keys(PAGE_NAMES), ...Object.keys(NAMED_BY_WHAT_IT_SHOWS)].filter(
			(route) => !fixed.includes(route === '/' ? '/' : route)
		);
		expect(gone, 'no page is at these addresses').toEqual([]);
	});

	it('leaves the tab’s title to the shared name', () => {
		const own = Object.keys(PAGE_NAMES).filter((route) => {
			const file = `src/routes${route}/+page.svelte`;
			return existsSync(file) && readFileSync(file, 'utf8').includes('<title>');
		});
		expect(own).toEqual([]);
	});

	it('words each row of the menu as its page', () => {
		const rows = (['admin', 'moderator', undefined] as const).flatMap((role) =>
			[true, false].flatMap((open) =>
				menuGroups(role, { plans: open, support: open, forum: open })
					.flat()
					.flatMap((section) => section.items)
			)
		);
		const apart = rows.filter((row) => row.path !== '/' && row.label !== PAGE_NAMES[row.path]);
		expect(apart).toEqual([]);
	});
});

describe('moved pages', () => {
	it('sends every old address to a page that is there', () => {
		for (const [from, to] of Object.entries(MOVED_PAGES)) {
			expect(fixed, `${from} goes to ${to}`).toContain(to);
			expect(fixed, `${from} is a page again, so it can't also forward`).not.toContain(from);
		}
	});

	it('moves the pages under a moved one, and leaves a room’s own link alone', () => {
		expect(movedPage('/workshop/guide/game')).toBe('/workshop/file-guide/game');
		expect(movedPage('/room-map/abc/')).toBe('/spaces/abc');
		expect(movedPage('/rooms/abc')).toBe('/spaces/abc');
		expect(movedPage('/developers/open-games')).toBe('/developer-api/open-games');
		expect(movedPage('/scripts/')).toBe('/workshop/search');
		expect(movedPage('/join/482913')).toBeUndefined();
		expect(movedPage('/')).toBeUndefined();
	});
});
