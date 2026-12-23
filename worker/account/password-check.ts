/**
 * Passwords that are too easy to guess, checked when one is set: known from other sites' leaks,
 * or little more than the app's name, or the person's own email address or username (OWASP ASVS
 * 5.0, 6.2.4, 6.2.11 and 6.2.12).
 *
 * Leaks come from Pwned Passwords, which is free and needs no key. It is sent the first 5 of the
 * 40 characters of the password's SHA-1 hash, and answers with every leaked hash that starts the
 * same (haveibeenpwned.com/API/v3#PwnedPasswords), so it never learns the password or whose it is.
 */
import { toHex } from '../../src/lib/core/codes/hash.ts';
import { APP_NAME, BRAND } from '../../src/lib/core/brand.ts';

const RANGE_URL = 'https://api.pwnedpasswords.com/range/';
const TIMEOUT_MS = 3000;
/** What must be left of a password once the words anyone could guess are taken out. */
const MIN_OWN_CHARACTERS = 6;

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Whether the password is little more than the app's name or what is known of the person. */
export function isPersonal(password: string, known: readonly (string | null | undefined)[]) {
	const words = [APP_NAME, BRAND.domain.split('.')[0], ...known]
		.map((word) => plain(word ?? ''))
		.filter((word) => word.length >= 4)
		.sort((a, b) => b.length - a.length);
	const typed = plain(password);
	const left = words.reduce((rest, word) => rest.replaceAll(word, ''), typed);
	return left !== typed && left.length < MIN_OWN_CHARACTERS;
}

/** Whether the password is in a known leak. False when the list can't be reached in time. */
export async function isLeaked(password: string): Promise<boolean> {
	const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password));
	const hash = toHex(digest).toUpperCase();
	try {
		const answer = await fetch(`${RANGE_URL}${hash.slice(0, 5)}`, {
			// Padded, so the size of the answer doesn't tell which range was asked for.
			headers: { 'Add-Padding': 'true' },
			redirect: 'manual',
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		if (!answer.ok) throw new Error(`status ${answer.status}`);
		return (await answer.text()).split('\n').some((line) => {
			const [suffix, count] = line.trim().split(':');
			return suffix === hash.slice(5) && Number(count) > 0;
		});
	} catch (e) {
		// A password can still be set while the list is down.
		console.warn('Leaked passwords not checked', String(e));
		return false;
	}
}
