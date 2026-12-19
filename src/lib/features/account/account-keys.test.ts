import { describe, expect, it } from 'vitest';
import { randomAccountId } from './account-id.ts';
import {
	bearerKey,
	keyText,
	LIBRARY_DOC_KINDS,
	parseKey,
	readKeyName,
	readScopes,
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

	it('needs at least one known scope, each once', () => {
		expect(readScopes(['library-write', 'workshop-read', 'library-write'])).toEqual([
			'workshop-read',
			'library-write'
		]);
		expect(readScopes(['library-read'])).toEqual(['library-read']);
		expect(readScopes([])).toBeUndefined();
		expect(readScopes(['library-read', 'account'])).toBeUndefined();
		expect(readScopes(['library'])).toBeUndefined();
		expect(readScopes('library-read')).toBeUndefined();
		expect(storedScopes('library-write,workshop-write,gone')).toEqual([
			'workshop-write',
			'library-write'
		]);
	});

	it('trims a name and refuses an empty or long one', () => {
		expect(readKeyName('  Publishing   agent ')).toBe('Publishing agent');
		expect(readKeyName('   ')).toBeUndefined();
		expect(readKeyName('x'.repeat(41))).toBeUndefined();
		expect(readKeyName(3)).toBeUndefined();
	});

	it('keeps settings and feedback out of the Library scope', () => {
		expect(LIBRARY_DOC_KINDS).toContain('script');
		expect(LIBRARY_DOC_KINDS).toContain('game-file');
		expect(LIBRARY_DOC_KINDS).not.toContain('settings');
		expect(LIBRARY_DOC_KINDS).not.toContain('feedback');
	});
});
