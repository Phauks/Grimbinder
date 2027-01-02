import { describe, expect, it } from 'vitest';
import {
	PROFILE_ITEM,
	APP_ITEMS,
	FRIENDS_ITEM,
	HELP_ITEMS,
	HISTORY_ITEM,
	isCurrent,
	LEGAL_ITEMS,
	menuGroups,
	NAV_SECTIONS,
	REPORTS_ITEM,
	placeOf,
	sectionOf
} from './nav.ts';

/** Every place in Play, Workshop and Create. */
const NAV_ITEMS = NAV_SECTIONS.flatMap((section) => section.items);

describe('navigation', () => {
	const scripts = NAV_ITEMS.find((item) => item.id === 'scripts')!;

	it('marks the item for its page and the pages under it', () => {
		expect(isCurrent(scripts, '/workshop/search')).toBe(true);
		expect(isCurrent(scripts, '/workshop/search/abc')).toBe(true);
		expect(isCurrent(scripts, '/workshop/searchx')).toBe(false);
		expect(isCurrent(scripts, '/')).toBe(false);
	});

	it('marks Join Game on a room’s own link', () => {
		const join = NAV_ITEMS.find((item) => item.id === 'join')!;
		expect(isCurrent(join, '/join/482913')).toBe(true);
		expect(isCurrent(join, '/join-game')).toBe(true);
	});

	it('marks Home only on the landing page itself', () => {
		const home = NAV_ITEMS.find((item) => item.id === 'home')!;
		expect(isCurrent(home, '/')).toBe(true);
		expect(isCurrent(home, '/workshop/search')).toBe(false);
	});

	it('gives every destination its own icon (Trevor, 2026-10-16)', () => {
		const icons = [
			...NAV_ITEMS,
			PROFILE_ITEM,
			FRIENDS_ITEM,
			HISTORY_ITEM,
			REPORTS_ITEM,
			...APP_ITEMS,
			...HELP_ITEMS,
			...LEGAL_ITEMS,
			{ icon: 'settings' }
		].map((item) => item.icon);
		expect(new Set(icons).size).toBe(icons.length);
	});

	it('lists each destination once', () => {
		const paths = NAV_ITEMS.map((item) => item.path);
		expect(new Set(paths).size).toBe(paths.length);
	});

	it('groups games first, then preparation (Trevor, 2026-10-16)', () => {
		expect(NAV_SECTIONS.map((section) => section.id)).toEqual(['games', 'workshop', 'build']);
		// Player view is reached from a join code, not the menu (Trevor, 2026-10-19).
		expect(NAV_ITEMS.some((item) => item.id === 'play')).toBe(false);
		// Join game and Resume game are one page (Trevor, 2026-10-28).
		// Public games are in Join game's list (Trevor, 2026-12-18 and 2027-01-02).
		expect(NAV_SECTIONS[0].items.map((item) => item.id)).toEqual(['home', 'room', 'join']);
		// Discover is the Workshop's front page (Trevor, 2026-12-26).
		expect(NAV_SECTIONS[1].items[0].id).toBe('discover');
	});

	it('opens the menu on the section of the page (Trevor, 2026-12-23)', () => {
		const closed = { plans: false, support: false, forum: false };
		const groups = menuGroups(undefined, closed);
		expect(sectionOf(groups, '/')).toBe('games');
		expect(sectionOf(groups, '/library')).toBe('workshop');
		expect(sectionOf(groups, '/workshop/abc123')).toBe('workshop');
		expect(sectionOf(groups, '/messages/abc')).toBe('social');
		expect(sectionOf(groups, '/extensions/obs-studio')).toBe('app');
		expect(sectionOf(groups, '/history')).toBe('you');
		expect(sectionOf(groups, '/about')).toBe('app');
		expect(sectionOf(groups, '/faq')).toBe('help');
		expect(sectionOf(groups, '/privacy')).toBe('legal');
		expect(sectionOf(groups, '/import-table')).toBe('build');
		expect(sectionOf(groups, '/import-table/scripts')).toBe('build');
		// Pages the menu doesn't list open it on Play.
		expect(sectionOf(groups, '/sheet/tb/chef')).toBe('games');
		expect(sectionOf(groups, '/reports')).toBe('games');
		expect(sectionOf(menuGroups('admin', closed), '/reports')).toBe('admin');
		// All a moderator has of it (Trevor, 2026-12-27).
		const moderates = menuGroups('moderator', closed);
		expect(sectionOf(moderates, '/reports')).toBe('moderate');
		expect(moderates.at(-1)![0].items.map((item) => item.id)).toEqual(['reports']);
		expect(sectionOf(moderates, '/accounts')).toBe('games');
	});

	it('gives a page’s bar its section, and none to a page the menu doesn’t list (Trevor, 2026-12-28)', () => {
		const closed = { plans: false, support: false, forum: false };
		const groups = menuGroups(undefined, closed);
		expect(placeOf(groups, '/workshop/charts')?.id).toBe('workshop');
		expect(placeOf(groups, '/new-game')?.id).toBe('games');
		expect(placeOf(groups, '/sheet/tb/chef')).toBeUndefined();
		expect(placeOf(groups, '/reports')).toBeUndefined();
	});

	it('sets Admin and Alpha apart by a line, as You is from Create (Trevor, 2026-12-25)', () => {
		const rail = (admin: boolean) =>
			menuGroups(admin ? 'admin' : undefined, {
				plans: false,
				support: false,
				forum: false
			}).map((group) => group.map((section) => section.id));
		expect(rail(true)).toEqual([
			['games', 'workshop', 'build'],
			['social', 'you', 'help', 'app', 'legal'],
			['admin', 'alpha']
		]);
		// No line left hanging for everyone else.
		expect(rail(false)).toEqual([
			['games', 'workshop', 'build'],
			['social', 'you', 'help', 'app', 'legal']
		]);
	});

	it('shows Admin and Alpha to admins alone, with what isn’t open yet in Alpha', () => {
		const ids = (admin: boolean, open: boolean, section: string) =>
			menuGroups(admin ? 'admin' : undefined, {
				plans: open,
				support: open,
				forum: open
			})
				.flat()
				.find((s) => s.id === section)
				?.items.map((item) => item.id);
		expect(ids(false, false, 'admin')).toBeUndefined();
		expect(ids(false, false, 'alpha')).toBeUndefined();
		expect(ids(true, false, 'alpha')).toEqual(['plans', 'support', 'forum']);
		for (const id of ['plans', 'support', 'forum'])
			expect(ids(true, false, 'admin')).not.toContain(id);
		// Gone once everything is open.
		expect(ids(true, true, 'alpha')).toBeUndefined();
		expect(ids(false, false, 'app')).not.toContain('plans');
		expect(ids(false, false, 'social')).toEqual([
			'messages',
			'friends',
			'groups',
			'events',
			'rulings'
		]);
		expect(ids(false, true, 'app')?.slice(0, 2)).toEqual(['plans', 'support']);
		expect(ids(false, true, 'social')).toEqual([
			'messages',
			'friends',
			'groups',
			'events',
			'rulings',
			'forum'
		]);
	});
});
