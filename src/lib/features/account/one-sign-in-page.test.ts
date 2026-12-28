import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { signInFrom } from './sign-in-page.ts';

// Trevor, 2026-12-24: "Whenever there is a requirement for a login page, make sure we route to
// the same page".

const ACCOUNT = 'src/lib/features/account';
const sources = globSync('src/**/*.{ts,svelte}').filter((path) => !path.endsWith('.test.ts'));
const using = (words: RegExp) =>
	sources.filter((path) => words.test(readFileSync(path, 'utf8'))).sort();

describe('the one sign-in page', () => {
	it('is the only screen with the sign-in form', () => {
		expect(using(/import\s.*SignInForm\.svelte/)).toEqual([`${ACCOUNT}/SignInPage.svelte`]);
		expect(using(/SignInPage\.svelte'/)).toEqual([
			'src/routes/+layout.svelte',
			'src/routes/sign-in/+page.svelte'
		]);
	});

	it('is the only screen that asks the server for a code or a password to sign in with', () => {
		expect(using(/accountApi\s*\.\s*(start|verifyCode|signInWithPassword|lookup)\(/)).toEqual([
			`${ACCOUNT}/SignInForm.svelte`
		]);
	});

	it('is opened by sign-in-page.ts alone, which knows the way back', () => {
		// page-names.ts and the page itself only say what it is called.
		expect(using(/['"`]\/sign-in\b/)).toEqual([
			`${ACCOUNT}/SignInPage.svelte`,
			`${ACCOUNT}/sign-in-page.ts`,
			'src/lib/features/shell/page-names.ts'
		]);
	});
});

describe('where a loaded /sign-in goes back to', () => {
	const from = (hash: string) => signInFrom(hash, 'https://app.example');
	it('is the page that asked, with its own search and hash', () => {
		expect(from('#/join-game?a=1#public')).toBe('/join-game?a=1#public');
	});
	it('is Home for no page, another site or itself', () => {
		for (const hash of [
			'',
			'#',
			'#x',
			'#https://bad.example/',
			'#//bad.example/x',
			'#/\\bad.example',
			'#/sign-in#/x'
		])
			expect(from(hash), hash).toBe('/');
	});
});
