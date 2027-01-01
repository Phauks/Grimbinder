import { describe, expect, it } from 'vitest';
import { grantable, grantsOf, scopesOf, summarise, switchHeld, switchOn } from './key-grants.ts';

describe('API key grants', () => {
	it('round-trips scopes through the switches', () => {
		const scopes = ['workshop.pages:read', 'library:read', 'workshop.items:write'] as const;
		expect(scopesOf(grantsOf(scopes))).toEqual([
			'workshop.pages:read',
			'library:read',
			'workshop.items:write'
		]);
	});

	it('lets a category switch stand for its parts', () => {
		const grants = grantsOf([]);
		grants.library.all.write = true;
		grants.library.parts.scripts.write = true;
		expect(scopesOf(grants)).toEqual(['library:write']);
	});

	it('lets Write stand for the Read beside it', () => {
		const grants = grantsOf([]);
		grants.workshop.parts.items.read = true;
		grants.workshop.parts.items.write = true;
		expect(scopesOf(grants)).toEqual(['workshop.items:write']);
		expect(switchOn(grants, 'workshop', 'items', 'read')).toBe(true);
		expect(switchHeld(grants, 'workshop', 'items', 'read')).toBe(true);
		expect(switchHeld(grants, 'workshop', 'items', 'write')).toBe(false);
		grants.library.all.write = true;
		expect(switchHeld(grants, 'library', undefined, 'read')).toBe(true);
		expect(switchOn(grants, 'library', 'scripts', 'read')).toBe(true);
	});

	it('grants nothing the server does not serve to keys', () => {
		const grants = grantsOf([]);
		grants.friends.all.read = true;
		grants.history.all.write = true;
		grants.friends.parts.groups.write = true;
		expect(scopesOf(grants)).toEqual([]);
		expect(grantable('friends', 'read')).toBe(false);
		expect(grantable('workshop', 'write')).toBe(true);
	});

	it('grants the parts of a category that isn’t granted whole', () => {
		const grants = grantsOf([]);
		expect(grantable('friends', 'read')).toBe(false);
		grants.friends.parts.groups.read = true;
		grants.history.parts.games.read = true;
		grants.history.parts.feedback.read = true;
		expect(scopesOf(grants)).toEqual([
			'friends.groups:read',
			'history.games:read',
			'history.feedback:read'
		]);
	});

	it('shows a part the server does not serve to keys switched off, even under its category', () => {
		const grants = grantsOf(['admin.games:read']);
		expect(grantable('admin', 'write', 'games')).toBe(false);
		expect(grantable('admin', 'read', 'games')).toBe(true);
		grants.admin.all.write = true;
		expect(switchOn(grants, 'admin', 'games', 'write')).toBe(false);
		expect(switchOn(grants, 'admin', 'games', 'read')).toBe(true);
		grants.admin.all.write = false;
		grants.admin.parts.games = { read: false, write: true };
		expect(scopesOf(grants)).toEqual([]);
	});

	it('summarises a key by category', () => {
		expect(summarise(['workshop:read', 'library.scripts:read', 'library.games:write'])).toEqual([
			{ area: 'workshop', read: 'all', write: [] },
			{ area: 'library', read: ['scripts', 'games'], write: ['games'] }
		]);
		expect(summarise(['library:write'])).toEqual([{ area: 'library', read: 'all', write: 'all' }]);
	});

	it('brings writing issues only by its own switch, never with all of Workshop', () => {
		const grants = grantsOf(['workshop:write']);
		expect(switchOn(grants, 'workshop', 'issues', 'write')).toBe(false);
		expect(switchHeld(grants, 'workshop', 'issues', 'write')).toBe(false);
		expect(switchOn(grants, 'workshop', 'issues', 'read')).toBe(true);
		expect(switchHeld(grants, 'workshop', 'issues', 'read')).toBe(true);
		expect(scopesOf(grants)).toEqual(['workshop:write']);
		const parts = ['items', 'versions', 'pages', 'favourites'];
		expect(summarise(scopesOf(grants))).toEqual([{ area: 'workshop', read: 'all', write: parts }]);

		grants.workshop.parts.issues.write = true;
		const scopes = scopesOf(grants);
		expect(scopes).toEqual(['workshop:write', 'workshop.issues:write']);
		expect(scopesOf(grantsOf(scopes))).toEqual(scopes);
		expect(summarise(scopes)).toEqual([{ area: 'workshop', read: 'all', write: 'all' }]);
	});
});
