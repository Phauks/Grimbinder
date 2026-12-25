import { afterEach, expect, it, vi } from 'vitest';
import {
	HELPER_API,
	type HelperResponse,
	type HelperStatus
} from '../src/lib/core/helper/helper.ts';
import { WEREWOLF } from '../src/lib/core/testing/games/index.ts';
import { HELPER_TRANSLATE_API } from '../src/lib/core/helper/translate.ts';
import { HELPER_ASKS } from '../src/lib/core/payments/plans.ts';
import { userStub } from './account/objects.ts';
import { handleHelper } from './helper/routes.ts';
import { helperMonth } from '../src/lib/core/helper/helper.ts';
import { ADMIN_EMAIL, Device, SITE, signedIn, testEnv } from './testing/client.ts';

const CHARACTER = {
	id: 'lamplighter',
	name: 'Lamplighter',
	team: 'villager',
	ability: 'Each night, choose a player.'
};
const ASK = {
	kind: 'character',
	game: 'ultimate-werewolf',
	turns: [{ by: 'person', text: 'Someone with a lamp' }]
};

/** What the model's host was sent: the model, its input and options. */
type Sent = [string, { messages: { role: string; content: string }[] }, { extraHeaders: object }];

/** Asks the route with a model that says `content`; nothing reaches Cloudflare. */
async function ask(device: Device, content: () => string, body: unknown = ASK, path = HELPER_API) {
	const run = vi.fn(async (...sent: Sent) => {
		void sent;
		return { choices: [{ message: { content: content() } }] };
	});
	const request = new Request(`${SITE}${path}`, {
		method: 'POST',
		headers: { Origin: SITE, 'Content-Type': 'application/json', Cookie: device.cookie ?? '' },
		body: JSON.stringify(body)
	});
	const env = { ...testEnv, SHARE_LIMITS: 'off', AI: { run } as unknown as Ai };
	const response = (await handleHelper(request, env, new URL(request.url)))!;
	return { response, run };
}

const good = () => JSON.stringify({ reply: 'Here.', character: CHARACTER, unsupported: [] });
const left = async (device: Device) =>
	((await (await device.get(HELPER_API)).json()) as HelperStatus).left;

afterEach(() => vi.restoreAllMocks());

it('is not there for anyone but an admin until Pro is sold', async () => {
	expect((await new Device().get(HELPER_API)).status).toBe(401);
	const device = await signedIn('someone@example.com');
	expect((await device.get(HELPER_API)).status).toBe(404);
	const { response, run } = await ask(device, good);
	expect(response.status).toBe(404);
	expect(run).not.toHaveBeenCalled();
});

it('answers with a draft the app reads, and counts the ask', async () => {
	const device = await signedIn(ADMIN_EMAIL);
	const before = await left(device);
	const { response, run } = await ask(device, good);
	expect(response.status).toBe(200);
	expect((await response.json()) as HelperResponse).toEqual({
		allowed: true,
		left: before - 1,
		answer: { reply: 'Here.', draft: CHARACTER, byHand: [] }
	});
	// The Worker's own instructions, and what they are for rather than who asks.
	const [, input, options] = run.mock.calls[0];
	expect(input.messages[0]).toMatchObject({ role: 'system' });
	expect(input.messages[1]).toEqual({ role: 'user', content: 'Someone with a lamp' });
	expect(options.extraHeaders).toEqual({ 'x-session-affinity': 'helper-ultimate-werewolf' });
	expect(JSON.stringify(run.mock.calls)).not.toContain(ADMIN_EMAIL);
});

// The server has the app's own games and nobody's Library, so a Workshop game comes with the ask.
it('writes for a game from the Library, sent whole, and refuses one it can not read', async () => {
	const device = await signedIn(ADMIN_EMAIL);
	const library = WEREWOLF;
	const { response, run } = await ask(device, good, { ...ASK, game: library });
	expect(((await response.json()) as HelperResponse).answer.draft).toEqual(CHARACTER);
	const [, input] = run.mock.calls[0];
	expect(input.messages[0].content).toContain('THE GAME: Werewolf.');
	const harbour = { ...library, name: 'Harbour' };
	const next = await ask(device, good, { ...ASK, game: harbour });
	expect(next.run.mock.calls[0][1].messages[0].content).toContain('THE GAME: Harbour.');

	for (const game of [
		'werewolf',
		{ ...library, types: [] },
		{ ...library, about: 'x'.repeat(20_000) }
	]) {
		const refused = await ask(device, good, { ...ASK, game });
		expect(refused.response.status).toBe(400);
		expect(refused.run).not.toHaveBeenCalled();
	}
});

it('gives the ask back when there is no answer, and never logs what was asked', async () => {
	const device = await signedIn(ADMIN_EMAIL);
	const before = await left(device);
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	const failed = await ask(device, () => {
		throw new Error('3040: Capacity temporarily exceeded');
	});
	expect(failed.response.status).toBe(502);
	expect(JSON.stringify(log.mock.calls)).not.toContain('lamp');
	const nonsense = await ask(device, () => 'no');
	expect(nonsense.response.status).toBe(422);
	expect(nonsense.run).toHaveBeenCalledTimes(2);
	expect(await left(device)).toBe(before);
});

it('translates what it is sent, as one of the same asks', async () => {
	const device = await signedIn(ADMIN_EMAIL);
	const before = await left(device);
	const texts = { name: 'Lamplighter' };
	const body = { from: 'en', to: 'es', texts, names: {} };
	const said = () => JSON.stringify({ name: 'Farolero' });
	const { response, run } = await ask(device, said, body, HELPER_TRANSLATE_API);
	expect(await response.json()).toEqual({
		allowed: true,
		left: before - 1,
		words: { name: 'Farolero' }
	});
	expect(run.mock.calls[0][2].extraHeaders).toEqual({ 'x-session-affinity': 'helper-translate' });
	// Nothing usable gives the ask back, and a talk isn't a translation.
	expect((await ask(device, () => '{}', body, HELPER_TRANSLATE_API)).response.status).toBe(422);
	expect((await ask(device, said, ASK, HELPER_TRANSLATE_API)).response.status).toBe(400);
	const other = await signedIn('someone@example.com');
	expect((await ask(other, said, body, HELPER_TRANSLATE_API)).response.status).toBe(404);
	expect(await left(device)).toBe(before - 1);
});

it('stops at the month’s asks, and refuses anything that is not one', async () => {
	const device = await signedIn(ADMIN_EMAIL);
	expect((await ask(device, good, { kind: 'character', turns: [] })).response.status).toBe(400);
	const month = helperMonth(Date.now());
	const account = userStub(testEnv, device.id);
	while (await account.takeHelperAsk(month, HELPER_ASKS));
	const { response, run } = await ask(device, good);
	expect(response.status).toBe(429);
	expect(run).not.toHaveBeenCalled();
	expect(await left(device)).toBe(0);
	// A new month starts again.
	expect(await account.helperAsked('2999-01')).toBe(0);
});
