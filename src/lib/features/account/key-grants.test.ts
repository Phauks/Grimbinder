import { describe, expect, it } from 'vitest';
import { grantable, grantsOf, scopesOf, summarise } from './key-grants.ts';

describe('API key grants', () => {
	it('round-trips scopes through the switches', () => {
		const scopes = [
			'workshop.items:read',
			'library:read',
			'workshop.items:write',
			'workshop.versions:write'
		] as const;
		expect(scopesOf(grantsOf(scopes))).toEqual([
			'workshop.items:read',
			'library:read',
			'workshop.items:write',
			'workshop.versions:write'
		]);
	});

	it('lets a category switch stand for its parts', () => {
		const grants = grantsOf([]);
		grants.library.all.write = true;
		grants.library.parts.scripts.write = true;
		expect(scopesOf(grants)).toEqual(['library:write']);
	});

	it('grants nothing on categories the server does not serve yet', () => {
		const grants = grantsOf([]);
		grants.profile.all.read = true;
		grants.history.parts.games.read = true;
		expect(scopesOf(grants)).toEqual([]);
		expect(grantable('profile', 'read')).toBe(false);
		expect(grantable('workshop', 'write')).toBe(true);
	});

	it('summarises a key by category', () => {
		expect(summarise(['workshop.items:read', 'workshop:write', 'library.scripts:read'])).toEqual([
			{ area: 'workshop', read: ['items'], write: 'all' },
			{ area: 'library', read: ['scripts'], write: [] }
		]);
	});
});
