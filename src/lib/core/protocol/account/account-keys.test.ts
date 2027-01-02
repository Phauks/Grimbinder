import { describe, expect, it } from 'vitest';
import { randomAccountId } from './account-id.ts';
import {
	adminKeyAllowed,
	bearerKey,
	GRANTABLE_SCOPES,
	keyText,
	LIBRARY_PARTS,
	parseKey,
	readItems,
	readKeyName,
	readKeyTimes,
	readScopes,
	scopesAllow,
	storedScopes
} from './account-keys.ts';

const accountId = randomAccountId();
const keyId = 'abcDEF012-_x';
const secret = 'A'.repeat(43);

describe('account keys', () => {
	it('reads back the key it writes', () => {
		const text = keyText({ accountId, keyId, secret });
		expect(text.startsWith('key.')).toBe(true);
		expect(parseKey(text)).toEqual({ accountId, keyId, secret });
		expect(parseKey(` ${text}\n`)).toEqual({ accountId, keyId, secret });
	});

	it('refuses text that is not a key', () => {
		for (const text of [
			'',
			`${accountId}.${keyId}.${secret}`,
			`other.${accountId}.${keyId}.${secret}`,
			`key.not-an-account.${keyId}.${secret}`,
			`key.${accountId}.short.${secret}`,
			`key.${accountId}.${keyId}.${secret.slice(1)}`,
			`key.${accountId}.${keyId}.${secret}.extra`,
			`key.${accountId}.${keyId}.${'A'.repeat(42)}!`
		]) {
			expect(parseKey(text)).toBeUndefined();
		}
	});

	it('takes a key only from a Bearer header', () => {
		expect(bearerKey('Bearer key.a.b.c')).toBe('key.a.b.c');
		expect(bearerKey('bearer  key.a.b.c ')).toBe('key.a.b.c');
		expect(bearerKey('Basic abc')).toBeUndefined();
		expect(bearerKey('Bearer two words')).toBeUndefined();
		expect(bearerKey(null)).toBeUndefined();
	});

	it('needs at least one grantable scope, each once, in dialog order', () => {
		expect(readScopes(['library.scripts:write', 'workshop:read', 'library.scripts:write'])).toEqual(
			['workshop:read', 'library.scripts:write']
		);
		expect(readScopes(['library:read'])).toEqual(['library:read']);
		expect(readScopes([])).toBeUndefined();
		expect(readScopes(['library:read', 'account:write'])).toBeUndefined();
		// What holds other people's details is never granted by its whole category.
		expect(readScopes(['friends:read'])).toBeUndefined();
		expect(readScopes(['history:read'])).toBeUndefined();
		expect(readScopes(['profile:read'])).toEqual(['profile:read']);
		expect(readScopes(['library.settings:read'])).toBeUndefined();
		expect(readScopes('library:read')).toBeUndefined();
		expect(storedScopes('library.games:write,workshop:write,gone')).toEqual([
			'workshop:write',
			'library.games:write'
		]);
	});

	it('lets a category scope cover every part of it, apart for reading and writing', () => {
		expect(scopesAllow(['workshop:write'], 'workshop.versions:write')).toBe(true);
		// What posts words under the account's name is never brought by the category.
		expect(scopesAllow(['workshop:write'], 'workshop.issues:write')).toBe(false);
		expect(scopesAllow(['workshop:write'], 'workshop.issues:read')).toBe(true);
		expect(scopesAllow(['workshop.issues:write'], 'workshop.issues:write')).toBe(true);
		// Write includes read, so a key can always see what it changes.
		expect(scopesAllow(['workshop:write'], 'workshop.versions:read')).toBe(true);
		expect(scopesAllow(['library.scripts:write'], 'library.scripts:read')).toBe(true);
		expect(scopesAllow(['library.scripts:write'], 'library.games:read')).toBe(false);
		expect(scopesAllow(['workshop.items:read'], 'workshop.items:write')).toBe(false);
		expect(scopesAllow(['workshop.items:write'], 'workshop.items:write')).toBe(true);
		expect(scopesAllow(['workshop.items:write'], 'workshop.versions:write')).toBe(false);
		expect(scopesAllow(['library:read'], 'workshop.items:read')).toBe(false);
		expect(GRANTABLE_SCOPES).toContain('library.labels:write');
		// Of History and friends, each part by name, and never the whole category.
		const some = GRANTABLE_SCOPES.filter((scope) => /^(history|friends)/.test(scope));
		expect(some).toEqual([
			'friends.friends:read',
			'friends.requests:read',
			'friends.groups:read',
			'friends.profiles:read',
			'friends.friends:write',
			'friends.requests:write',
			'history.games:read',
			'history.feedback:read'
		]);
		// Every Library kind and pictures, and favourites (Trevor, 2027-01-01).
		expect(GRANTABLE_SCOPES).toContain('library.items:write');
		expect(GRANTABLE_SCOPES).toContain('library.pictures:read');
		expect(GRANTABLE_SCOPES).toContain('workshop.favourites:read');
		expect(GRANTABLE_SCOPES).toContain('workshop.favourites:write');
	});

	it('makes an admin key of admin permissions alone, for 90 days at most', () => {
		const DAY = 24 * 60 * 60 * 1000;
		const allowed = (change: object) =>
			adminKeyAllowed(
				{
					name: 'Agent',
					scopes: ['admin.feedback:write'],
					items: null,
					addresses: null,
					startsAt: null,
					expiresAt: 90 * DAY,
					...change
				},
				0
			);
		expect(allowed({})).toBe(true);
		expect(allowed({ expiresAt: null })).toBe(false);
		expect(allowed({ expiresAt: 92 * DAY })).toBe(false);
		expect(allowed({ scopes: ['library:read', 'admin.server:read'] })).toBe(false);
		// Only feedback can be written, and each part is named: no scope covers them all.
		expect(GRANTABLE_SCOPES.filter((scope) => scope.startsWith('admin'))).toEqual([
			'admin.server:read',
			'admin.games:read',
			'admin.feedback:read',
			'admin.feedback:write'
		]);
	});

	it('takes all Workshop items, or a list of item ids', () => {
		expect(readItems(null)).toBeNull();
		expect(readItems(['abcdef1234', 'abcdef1234'])).toEqual(['abcdef1234']);
		expect(readItems([])).toBeUndefined();
		expect(readItems(['not an id'])).toBeUndefined();
	});

	it('starts a key now or later, and ends it after now and its start, or never', () => {
		expect(readKeyTimes(null, null, 100)).toEqual({ startsAt: null, expiresAt: null });
		expect(readKeyTimes(200, 300, 100)).toEqual({ startsAt: 200, expiresAt: 300 });
		expect(readKeyTimes(null, 100, 100)).toBeUndefined();
		expect(readKeyTimes(300, 200, 100)).toBeUndefined();
		expect(readKeyTimes('200', null, 100)).toBeUndefined();
		expect(readKeyTimes(1.5, null, 100)).toBeUndefined();
	});

	it('trims a name and refuses an empty or long one', () => {
		expect(readKeyName('  Publishing   agent ')).toBe('Publishing agent');
		expect(readKeyName('   ')).toBeUndefined();
		expect(readKeyName('x'.repeat(41))).toBeUndefined();
		expect(readKeyName(3)).toBeUndefined();
	});

	it('keeps settings and feedback out of the Library', () => {
		expect(LIBRARY_PARTS.script).toBe('scripts');
		expect(LIBRARY_PARTS['game-file']).toBe('games');
		expect(LIBRARY_PARTS.settings).toBeUndefined();
		expect(LIBRARY_PARTS.feedback).toBeUndefined();
	});
});
