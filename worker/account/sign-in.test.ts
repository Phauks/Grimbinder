import { runInDurableObject } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	ACCEPT_POLICY_API,
	CODE_TTL_MS,
	MAX_CODE_ATTEMPTS,
	MAX_CODES_PER_HOUR,
	MAX_WRONG_CODES_PER_DAY,
	CONFIRMED_MS,
	MAX_PASSWORD_FAILURES,
	PRIVACY_VERSION,
	readSignInHash,
	MAX_SESSION_MS,
	SESSION_IDLE_MS,
	SHORT_SESSION_IDLE_MS,
	type SessionInfo,
	type UserResponse
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import { CANCEL_API, MANAGE_API } from '../../src/lib/core/payments/payments-api.ts';
import { Device, FIRST_PASSWORD, signedIn, testEnv } from '../testing/client.ts';
import { localAccounts } from './objects.ts';

const HOUR = 60 * 60 * 1000;
const PASSWORD = 'a long enough password';

/** Moves the server's clock on; stored times and ages follow it. */
function later(ms: number): void {
	vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + ms });
}

afterEach(() => vi.useRealTimers());

/** A code that isn't `code`. */
const wrong = (code: string) => (code === '000000' ? '000001' : '000000');

const verify = (device: Device, email: string, code: string, password: unknown = FIRST_PASSWORD) =>
	device.post('/api/auth/verify', { email, code, password, acceptPrivacy: PRIVACY_VERSION });

describe('signing in with a code', () => {
	it('makes one account per address, whatever its capitals', async () => {
		const first = await signedIn('Casey@Example.com');
		const second = await signedIn('casey@example.com');
		expect(second.id).toBe(first.id);
		expect((await second.session()).user?.email).toBe('Casey@Example.com');
	});

	it('takes a code once', async () => {
		const device = new Device();
		const code = await device.askCode('once@example.com');
		expect((await verify(device, 'once@example.com', code)).status).toBe(200);
		expect((await verify(new Device(), 'once@example.com', code)).status).toBe(410);
	});

	it('refuses a code sent to another address', async () => {
		const device = new Device();
		const mine = await device.askCode('mine@example.com');
		let theirs = await device.askCode('theirs@example.com');
		while (theirs === mine) theirs = await device.askCode('theirs@example.com');
		expect((await verify(device, 'theirs@example.com', mine)).status).toBe(401);
	});

	it('drops a code after too many wrong ones, the right one included', async () => {
		const device = new Device();
		const code = await device.askCode('guess@example.com');
		for (let i = 1; i < MAX_CODE_ATTEMPTS; i++) {
			expect((await verify(device, 'guess@example.com', wrong(code))).status).toBe(401);
		}
		expect((await verify(device, 'guess@example.com', wrong(code))).status).toBe(410);
		expect((await verify(device, 'guess@example.com', code)).status).toBe(410);
	});

	it('stops taking codes for an address after a day of wrong ones, but not its link', async () => {
		const email = 'guessed@example.com';
		await signedIn(email);
		const ask = async () => {
			const answer = await new Device().post('/api/auth/start', { email });
			return ((await answer.json()) as { preview: { code: string; link: string } }).preview;
		};
		let given = 0;
		while (given < MAX_WRONG_CODES_PER_DAY) {
			const { code } = await ask();
			for (let i = 0; i < MAX_CODE_ATTEMPTS && given < MAX_WRONG_CODES_PER_DAY; i++, given++) {
				expect([401, 410]).toContain((await verify(new Device(), email, wrong(code))).status);
			}
		}
		const { code, link } = await ask();
		expect((await verify(new Device(), email, code)).status).toBe(429);
		const token = readSignInHash(new URL(link).hash)!.token;
		const byLink = { email, token, acceptPrivacy: PRIVACY_VERSION };
		expect((await new Device().post('/api/auth/verify', byLink)).status).toBe(200);
		later(24 * HOUR + 1000);
		expect((await verify(new Device(), email, (await ask()).code)).status).toBe(200);
	});

	it('drops a code once it is too old', async () => {
		const device = new Device();
		const code = await device.askCode('slow@example.com');
		later(CODE_TTL_MS + 1000);
		expect((await verify(device, 'slow@example.com', code)).status).toBe(410);
	});

	it('sends an address only so many codes an hour', async () => {
		const email = 'flood@example.com';
		for (let i = 0; i < MAX_CODES_PER_HOUR; i++) await new Device().askCode(email);
		expect((await new Device().post('/api/auth/start', { email })).status).toBe(429);
		later(HOUR + 1000);
		expect((await new Device().post('/api/auth/start', { email })).status).toBe(200);
	});

	it('limits the codes asked for from one network address', async () => {
		const device = new Device();
		const answers: number[] = [];
		// The limit counts by the clock's minute: when one turns part way, the 20 start again.
		for (let i = 0; i < 41 && answers.at(-1) !== 429; i++) {
			answers.push(
				(await device.post('/api/auth/start', { email: `many-${i}@example.com` })).status
			);
		}
		expect(answers.slice(0, 20)).toEqual(Array(20).fill(200));
		expect(answers.at(-1)).toBe(429);
	});

	it('asks for the privacy policy first, and the same code still works', async () => {
		const device = new Device();
		const email = 'policy@example.com';
		const code = await device.askCode(email);
		const password = FIRST_PASSWORD;
		const asked = await device.post('/api/auth/verify', { email, code, password });
		expect(asked.status).toBe(403);
		expect(await asked.json()).toMatchObject({
			privacy: { version: PRIVACY_VERSION, creating: true }
		});
		const old = await device.post('/api/auth/verify', {
			email,
			code,
			password,
			acceptPrivacy: '2020-01-01'
		});
		expect(old.status).toBe(403);
		expect((await verify(device, email, code)).status).toBe(200);
	});

	it('asks someone still signed in to accept policies that changed', async () => {
		const device = new Device();
		const id = await device.signIn('stays@example.com');
		const due = async () =>
			((await (await device.get('/api/auth/session')).json()) as SessionInfo).user?.policyDue;
		expect(await due()).toBeUndefined();
		// What they accepted, before the policies changed.
		await localAccounts(testEnv).user(id).acceptPrivacy('2020-01-01', Date.now());
		expect(await due()).toBe(PRIVACY_VERSION);

		// An older version, or none, leaves them to accept.
		for (const body of [{ acceptPrivacy: '2020-01-01' }, {}]) {
			const { user } = (await (await device.put(ACCEPT_POLICY_API, body)).json()) as UserResponse;
			expect(user.policyDue).toBe(PRIVACY_VERSION);
		}
		const { user } = (await (
			await device.put(ACCEPT_POLICY_API, { acceptPrivacy: PRIVACY_VERSION })
		).json()) as UserResponse;
		expect(user).toMatchObject({ id });
		expect(user.policyDue).toBeUndefined();
		expect(await due()).toBeUndefined();
		expect((await new Device().put(ACCEPT_POLICY_API, {})).status).toBe(401);
	});

	it('keeps codes and session secrets only as hashes', async () => {
		const device = new Device();
		const email = 'hashes@example.com';
		const code = await device.askCode(email);
		const accounts = localAccounts(testEnv);
		const pending = await runInDurableObject(accounts.address(email), (_, state) =>
			JSON.stringify(state.storage.sql.exec('SELECT * FROM pending').toArray())
		);
		expect(pending).toContain('code_hash');
		expect(pending).not.toContain(`"${code}"`);
		const id = await signedIn(email).then((d) => {
			device.cookie = d.cookie;
			return d.id;
		});
		const sessions = await runInDurableObject(accounts.user(id), (_, state) =>
			JSON.stringify(state.storage.sql.exec('SELECT * FROM sessions').toArray())
		);
		expect(sessions).toContain('token_hash');
		expect(sessions).not.toContain(device.cookie!.split('.')[1]);
	});
});

describe('the username a new account asks for', () => {
	const ask = (email: string, username: string) =>
		new Device().post('/api/auth/start', { email, username, password: FIRST_PASSWORD });
	const codeOf = async (answer: Response) =>
		((await answer.json()) as { preview: { code: string } }).preview.code;
	const nameAfter = async (email: string, code: string) => {
		const answer = await verify(new Device(), email, code);
		return ((await answer.json()) as { user: { username: string | null } }).user.username;
	};

	it('is the account’s once its code is used', async () => {
		const code = await codeOf(await ask('dana@example.com', 'Dana'));
		expect(await nameAfter('dana@example.com', code)).toBe('Dana');
		// Taken from then on, whatever its capitals, and said before a code is sent.
		const refused = await ask('other-dana@example.com', 'dANA');
		expect(refused.status).toBe(409);
		expect(await refused.json()).toEqual({ error: 'That username is taken.' });
	});

	it('must be a username', async () => {
		expect((await ask('rude@example.com', 'a b')).status).toBe(400);
	});

	it('goes to the first to finish, and the other account starts without one', async () => {
		const first = await codeOf(await ask('race-1@example.com', 'Racer'));
		const second = await codeOf(await ask('race-2@example.com', 'racer'));
		expect(await nameAfter('race-2@example.com', second)).toBe('racer');
		expect(await nameAfter('race-1@example.com', first)).toBeNull();
	});

	it('is only for the code it was asked with, and never renames an account', async () => {
		await ask('twice@example.com', 'Forgotten');
		const plain = await new Device().askCode('twice@example.com');
		expect(await nameAfter('twice@example.com', plain)).toBeNull();
		const later = await codeOf(await ask('twice@example.com', 'Renamed'));
		expect(await nameAfter('twice@example.com', later)).toBeNull();
	});
});

describe('the password a new account needs', () => {
	const ask = async (email: string, username: string, password?: unknown) => {
		const answer = await new Device().post('/api/auth/start', { email, username, password });
		return { status: answer.status, body: (await answer.json()) as Record<string, unknown> };
	};

	it('is asked for before the account is made, and the same code still works', async () => {
		const email = 'needs-one@example.com';
		const code = await new Device().askCode(email);
		const refused = await new Device().post('/api/auth/verify', {
			email,
			code,
			acceptPrivacy: PRIVACY_VERSION
		});
		expect(refused.status).toBe(400);
		expect(((await refused.json()) as { error: string }).error).toContain('needs a password');
		const looked = await new Device().post('/api/auth/lookup', { email });
		expect(await looked.json()).toEqual({ account: false, password: false });

		expect((await verify(new Device(), email, code)).status).toBe(200);
		const known = await new Device().post('/api/auth/lookup', { email });
		expect(await known.json()).toEqual({ account: true, password: true });
		const signedInWith = await new Device().post('/api/auth/password', {
			email,
			password: FIRST_PASSWORD
		});
		expect(signedInWith.status).toBe(200);
	});

	it('is not mentioned to a wrong code, which counts like any other', async () => {
		const email = 'guesses@example.com';
		const code = await new Device().askCode(email);
		const guess = () =>
			new Device().post('/api/auth/verify', {
				email,
				code: wrong(code),
				acceptPrivacy: PRIVACY_VERSION
			});
		for (let i = 1; i < MAX_CODE_ATTEMPTS; i++) expect((await guess()).status).toBe(401);
		expect((await guess()).status).toBe(410);
		expect((await verify(new Device(), email, code)).status).toBe(410);
	});

	it('is checked again with the code, which is not used up by a bad one', async () => {
		const email = 'persephone-two@example.com';
		const code = await new Device().askCode(email);
		expect((await verify(new Device(), email, code, 'short')).status).toBe(400);
		expect((await verify(new Device(), email, code, 'persephone-two26')).status).toBe(400);
		expect((await verify(new Device(), email, code)).status).toBe(200);
	});

	it('is checked before a code is sent, so another can be typed', async () => {
		const email = 'checked@example.com';
		// An app from before the field shows these words, so its owner knows what to do.
		const old = await ask(email, 'Checked');
		expect(old).toEqual({
			status: 400,
			body: { error: 'A new account needs a password. Refresh the app if it does not ask for one.' }
		});
		expect((await ask(email, 'Checked', 'short')).status).toBe(400);
		// Little more than the username or the address.
		expect((await ask(email, 'Checkmate', 'checkmate2026')).status).toBe(400);
		expect((await ask(email, 'Checked', FIRST_PASSWORD)).status).toBe(200);
	});

	it('is never kept with the code, nor sent a link that would go without it', async () => {
		const email = 'no-link@example.com';
		const { body } = await ask(email, 'NoLink', FIRST_PASSWORD);
		expect(body.preview).toEqual({ code: expect.any(String) });
		const code = (body.preview as { code: string }).code;
		// The code's own request picks it: whoever asked for the code may be someone else.
		await verify(new Device(), email, code, 'the owner picked this');
		const typed = (password: string) =>
			new Device().post('/api/auth/password', { email, password });
		expect((await typed(FIRST_PASSWORD)).status).toBe(401);
		expect((await typed('the owner picked this')).status).toBe(200);
	});

	it('never replaces the one an account has', async () => {
		const email = 'keeps@example.com';
		const device = await signedIn(email);
		const code = await new Device().askCode(email);
		expect((await verify(new Device(), email, code, 'another password')).status).toBe(200);
		expect((await device.session()).user?.id).toBe(device.id);
		const typed = (password: string) =>
			new Device().post('/api/auth/password', { email, password });
		expect((await typed('another password')).status).toBe(401);
		expect((await typed(FIRST_PASSWORD)).status).toBe(200);
	});
});

describe('the session cookie', () => {
	it("can't be read by pages or sent over plain HTTP or to other paths", async () => {
		const device = new Device();
		const code = await device.askCode('cookie@example.com');
		const cookie = (await verify(device, 'cookie@example.com', code)).headers.get('Set-Cookie');
		for (const part of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/api', 'Max-Age=']) {
			expect(cookie).toContain(part);
		}
	});

	it('works only with its own secret and account', async () => {
		const ann = await signedIn('ann@example.com');
		const bob = await signedIn('bob@example.com');
		const [name, secret] = [ann.cookie!.split('=')[0], bob.cookie!.split('.')[1]];
		const forged = new Device();
		forged.cookie = `${name}=${ann.id}.${secret}`;
		expect((await forged.session()).user).toBeNull();
		forged.cookie = `${name}=${ann.id}.`;
		expect((await forged.session()).user).toBeNull();
		expect((await ann.session()).user?.id).toBe(ann.id);
	});

	it('stops working once signed out, on that device only', async () => {
		const phone = await signedIn('two@example.com');
		const laptop = await signedIn('two@example.com');
		const kept = phone.cookie;
		expect((await phone.post('/api/auth/sign-out')).status).toBe(200);
		phone.cookie = kept;
		expect((await phone.session()).user).toBeNull();
		expect((await laptop.session()).user?.id).toBe(laptop.id);
	});

	it('ends after long enough unused', async () => {
		const device = await signedIn('idle@example.com');
		later(SESSION_IDLE_MS - HOUR);
		expect((await device.session()).user).not.toBeNull();
		later(SESSION_IDLE_MS + HOUR);
		expect((await device.session()).user).toBeNull();
	});

	it('ends a year after signing in, however much it is used', async () => {
		const device = await signedIn('regular@example.com');
		// Used every 100 days: never idle for long, and the fourth time is over a year on.
		for (let visit = 1; visit <= 3; visit++) {
			later(100 * 24 * HOUR);
			expect((await device.session()).user).not.toBeNull();
		}
		later(MAX_SESSION_MS - 300 * 24 * HOUR + HOUR);
		expect((await device.session()).user).toBeNull();
	});

	it('ends sooner without Keep me signed in', async () => {
		const device = new Device();
		const email = 'borrowed@example.com';
		const code = await device.askCode(email);
		const answer = await device.post('/api/auth/verify', {
			email,
			code,
			password: FIRST_PASSWORD,
			acceptPrivacy: PRIVACY_VERSION,
			remember: false
		});
		expect(answer.headers.get('Set-Cookie')).not.toContain('Max-Age');
		device.keepCookie(answer);
		expect((await device.session()).user).not.toBeNull();
		later(SHORT_SESSION_IDLE_MS + 1000);
		expect((await device.session()).user).toBeNull();
	});
});

describe('requests from other sites', () => {
	it('change nothing, even with the cookie', async () => {
		const device = await signedIn('target@example.com');
		const elsewhere = { Origin: 'https://example.net' };
		expect((await device.post('/api/auth/sign-out', {}, elsewhere)).status).toBe(403);
		expect((await device.put('/api/account/username', { username: 'x' }, elsewhere)).status).toBe(
			403
		);
		expect(
			(await device.post('/api/auth/sign-out', {}, { 'Content-Type': 'text/plain' })).status
		).toBe(403);
		expect((await device.session()).user?.id).toBe(device.id);
	});
});

describe('passwords', () => {
	const signInWith = (device: Device, email: string, password: string) =>
		device.post('/api/auth/password', { email, password });

	it('sign in, and a changed one signs out every other device', async () => {
		const email = 'password@example.com';
		const phone = await signedIn(email);
		expect((await phone.put('/api/account/password', { password: PASSWORD })).status).toBe(200);
		const laptop = new Device();
		const answer = await signInWith(laptop, email, PASSWORD);
		expect(answer.status).toBe(200);
		laptop.keepCookie(answer);

		expect((await phone.put('/api/account/password', { password: `${PASSWORD}!` })).status).toBe(
			200
		);
		expect((await phone.session()).user?.id).toBe(phone.id);
		expect((await laptop.session()).user).toBeNull();
		expect((await signInWith(new Device(), email, PASSWORD)).status).toBe(401);
	});

	it("can't be the person's own address", async () => {
		const device = await signedIn('persephone@example.com');
		const answer = await device.put('/api/account/password', { password: 'Persephone2026' });
		expect(answer.status).toBe(400);
		const kept = await signInWith(new Device(), 'persephone@example.com', FIRST_PASSWORD);
		expect(kept.status).toBe(200);
	});

	it('answer the same for a wrong password, no password and no account', async () => {
		const withPassword = await signedIn('has@example.com');
		await withPassword.put('/api/account/password', { password: PASSWORD });
		// An account from before sign-up asked for one.
		const { id } = await signedIn('hasnt@example.com');
		await runInDurableObject(localAccounts(testEnv).user(id), (_, state) => {
			state.storage.sql.exec('DELETE FROM password');
		});
		const answers = await Promise.all(
			['has@example.com', 'hasnt@example.com', 'nobody@example.com'].map(async (email) => {
				const answer = await signInWith(new Device(), email, 'not the password');
				return `${answer.status} ${await answer.text()}`;
			})
		);
		expect(new Set(answers).size).toBe(1);
		expect(answers[0]).toMatch(/^401 /);
	});

	it('wait an hour after too many wrong ones, from any address', async () => {
		const email = 'attacked@example.com';
		const owner = await signedIn(email);
		await owner.put('/api/account/password', { password: PASSWORD });
		for (let i = 0; i < MAX_PASSWORD_FAILURES; i++) {
			expect((await signInWith(new Device(), email, 'guess number')).status).toBe(401);
		}
		expect((await signInWith(new Device(), email, PASSWORD)).status).toBe(429);
		// A code still gets its owner in.
		expect((await signedIn(email)).id).toBe(owner.id);
		later(HOUR + 1000);
		expect((await signInWith(new Device(), email, PASSWORD)).status).toBe(200);
	});
});

describe('confirming it is you', () => {
	/** Signed in longer ago than counts as confirmed. */
	async function idle(email: string) {
		const device = await signedIn(email);
		later(CONFIRMED_MS + 1000);
		return device;
	}
	const code = async (device: Device) => {
		const answer = await device.post('/api/account/confirm/start');
		return ((await answer.json()) as { preview: { code: string } }).preview.code;
	};

	it('comes before every change that could take an account over or end it', async () => {
		const device = await idle('held@example.com');
		const key = { name: 'Key', scopes: ['library:read'] };
		const asked = [
			await device.get('/api/account/confirm'),
			await device.put('/api/account/password', { password: PASSWORD }),
			await device.post('/api/account/email/start', { email: 'thief@example.com' }),
			await device.post('/api/account/email/verify', {
				email: 'thief@example.com',
				code: '123456'
			}),
			await device.post('/api/account/keys', key),
			await device.put('/api/account/keys/abc', key),
			await device.post(MANAGE_API),
			await device.delete('/api/account')
		];
		for (const answer of asked) {
			expect(answer.status).toBe(403);
			expect(await answer.json()).toMatchObject({ confirm: true });
		}
		// Anything else goes on as before, ending a plan included.
		expect((await device.post(CANCEL_API)).status).toBe(200);
		expect((await device.put('/api/account/username', { username: 'Holder' })).status).toBe(200);
		const kept = { email: 'held@example.com', password: FIRST_PASSWORD };
		expect((await new Device().post('/api/auth/password', kept)).status).toBe(200);
	});

	it('takes the code sent to the account, on that device and for a while', async () => {
		const phone = await idle('phone-and-laptop@example.com');
		const laptop = await signedIn('phone-and-laptop@example.com');
		later(CONFIRMED_MS + 1000);
		const sent = await code(phone);
		expect((await phone.post('/api/account/confirm', { code: wrong(sent) })).status).toBe(401);
		expect((await phone.post('/api/account/confirm', { code: sent })).status).toBe(200);
		expect((await phone.put('/api/account/password', { password: PASSWORD })).status).toBe(200);
		expect((await laptop.get('/api/account/confirm')).status).not.toBe(200);
		later(CONFIRMED_MS + 1000);
		expect((await phone.get('/api/account/confirm')).status).toBe(403);
	});

	it('takes the password, and counts wrong ones with sign-in', async () => {
		const email = 'confirms@example.com';
		const device = await signedIn(email);
		await device.put('/api/account/password', { password: PASSWORD });
		later(CONFIRMED_MS + 1000);
		expect((await device.post('/api/account/confirm', { password: PASSWORD })).status).toBe(200);
		expect((await device.get('/api/account/confirm')).status).toBe(200);
		for (let i = 0; i < MAX_PASSWORD_FAILURES; i++) {
			expect((await device.post('/api/account/confirm', { password: 'a guess' })).status).toBe(401);
		}
		expect((await device.post('/api/account/confirm', { password: PASSWORD })).status).toBe(429);
	});

	it('does not take a code made to sign in, nor sign in with its own', async () => {
		const email = 'purposes@example.com';
		const device = await idle(email);
		const signInCode = await new Device().askCode(email);
		expect((await device.post('/api/account/confirm', { code: signInCode })).status).toBe(410);
		const own = await code(device);
		if (own !== signInCode) expect((await verify(new Device(), email, own)).status).toBe(401);
	});
});

describe('signing in again in the same browser', () => {
	it('ends the session it had', async () => {
		const device = await signedIn('again@example.com');
		const before = device.cookie;
		await device.signIn('again@example.com');
		const old = new Device();
		old.cookie = before;
		expect((await old.session()).user).toBeNull();
		expect((await device.session()).user?.id).toBe(device.id);
	});
});

describe('changing and deleting an account', () => {
	it('moves to a new address, which then signs in to the same account', async () => {
		const device = await signedIn('before@example.com');
		const start = await device.post('/api/account/email/start', { email: 'after@example.com' });
		const { preview } = (await start.json()) as { preview: { code: string } };
		const done = await device.post('/api/account/email/verify', {
			email: 'after@example.com',
			code: preview.code
		});
		expect(done.status).toBe(200);
		expect((await signedIn('after@example.com')).id).toBe(device.id);
		expect((await signedIn('before@example.com')).id).not.toBe(device.id);
	});

	it("can't take an address another account has", async () => {
		await signedIn('taken@example.com');
		const device = await signedIn('mover@example.com');
		const start = await device.post('/api/account/email/start', { email: 'taken@example.com' });
		const { preview } = (await start.json()) as { preview: { code: string } };
		const answer = await device.post('/api/account/email/verify', {
			email: 'taken@example.com',
			code: preview.code
		});
		expect(answer.status).toBe(409);
	});

	it('gives a username to one account at a time', async () => {
		const first = await signedIn('first@example.com', 'Rowan');
		const second = await signedIn('second@example.com');
		expect((await second.put('/api/account/username', { username: 'rowan' })).status).toBe(409);
		expect((await first.put('/api/account/username', { username: 'Hazel' })).status).toBe(200);
		// Kept for the first a while (old-names.test.ts), who may go back to it.
		expect((await second.put('/api/account/username', { username: 'rowan' })).status).toBe(409);
		expect((await first.put('/api/account/username', { username: 'Rowan' })).status).toBe(200);
	});

	it('leaves nothing behind when deleted, and frees its email and username', async () => {
		const device = await signedIn('leaving@example.com', 'Leaver');
		await device.put('/api/account/docs/script/one', { baseRev: 0, body: ['imp'] });
		expect((await device.delete('/api/account')).status).toBe(200);
		expect((await device.session()).user).toBeNull();

		const account = localAccounts(testEnv).user(device.id);
		expect(await account.exportAll()).toMatchObject({ user: undefined, sessions: [] });
		const docs = await runInDurableObject(account, (_, { storage }) =>
			storage.sql.exec('SELECT id FROM doc').toArray()
		);
		expect(docs).toEqual([]);
		const directory = testEnv.ACCOUNT_DIRECTORY!;
		const listed = await directory.get(directory.idFromName('all')).ids();
		expect(listed).not.toContain(device.id);
		const other = await signedIn('other-leaver@example.com', 'Leaver');
		expect(other.id).not.toBe(device.id);
		expect((await signedIn('leaving@example.com')).id).not.toBe(device.id);
	});
});

describe('saying you are 18 or over', () => {
	it('is kept with its date, stays from the first time, and can be taken back', async () => {
		const me = await signedIn('grown@example.com');
		const say = async (adult: unknown) => me.put('/api/account/adult', { adult });
		expect((await me.session()).user).toMatchObject({ adult: false, adultAt: null });
		expect((await say(true)).status).toBe(200);
		const { adultAt } = (await me.session()).user!;
		expect(adultAt).toBeGreaterThan(0);
		later(HOUR);
		await say(true);
		expect((await me.session()).user).toMatchObject({ adult: true, adultAt });
		await say(false);
		expect((await me.session()).user).toMatchObject({ adult: false, adultAt: null });
		expect((await say('yes')).status).toBe(400);
	});
});

describe('the security log', () => {
	it('names what happened and the account, never an address, a code or a password', async () => {
		const log = vi.spyOn(console, 'log').mockImplementation(() => {});
		const email = 'logged@example.com';
		const device = await signedIn(email);
		const code = await new Device().askCode(email);
		await verify(new Device(), email, wrong(code));
		await device.put('/api/account/password', { password: PASSWORD });
		await new Device().get('/api/account/sessions');
		const events = log.mock.calls
			.map(([entry]) => entry as { security?: string })
			.filter((entry) => entry.security);
		log.mockRestore();
		expect(events).toEqual([
			{ security: 'sign-in', account: device.id, by: 'code' },
			{ security: 'sign-in-refused', by: 'code', reason: 'wrong' },
			{ security: 'refused', status: 401, method: 'POST', path: '/api/auth/verify' },
			{ security: 'password-changed', account: device.id },
			{ security: 'refused', status: 401, method: 'GET', path: '/api/account/sessions' }
		]);
		const text = JSON.stringify(events);
		for (const secret of [email, code, PASSWORD]) expect(text).not.toContain(secret);
	});
});
