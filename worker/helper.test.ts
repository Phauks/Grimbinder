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
	game: WEREWOLF,
	turns: [{ by: 'person', text: 'Someone with a lamp' }]
};

/** What the model's host was sent: the model, its input and options. */
type Sent = [
	string,
	{ messages: { role: string; content: string }[]; system?: { text: string }[] },
	{ extraHeaders: object; gateway?: object }
];

/** Asks the route with models that say `content`, each in its own form; nothing reaches Cloudflare. */
async function ask(
	device: Device,
	content: (model: string) => string,
	body: unknown = ASK,
	path = HELPER_API,
	answers?: () => Promise<object>
) {
	const run = vi.fn(async (...sent: Sent) => {
		const text = content(sent[0]);
		return sent[0].startsWith('anthropic/')
			? { stop_reason: 'end_turn', content: [{ type: 'text', text }] }
			: { choices: [{ message: { content: text } }] };
	});
	const request = new Request(`${SITE}${path}`, {
		method: 'POST',
		headers: { Origin: SITE, 'Content-Type': 'application/json', Cookie: device.cookie ?? '' },
		body: JSON.stringify(body)
	});
	const env = { ...testEnv, SHARE_LIMITS: 'off', AI: { run: answers ?? run } as unknown as Ai };
	const response = (await handleHelper(request, env, new URL(request.url)))!;
	return { response, run };
}

/** One sign-in for all of these: an address is sent only so many codes. */
let signed: Awaited<ReturnType<typeof signedIn>> | undefined;
async function admin() {
	signed ??= await signedIn(ADMIN_EMAIL);
	await signed.put('/api/account/adult', { adult: true });
	return signed;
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
	const device = await admin();
	const before = await left(device);
	const { response, run } = await ask(device, good);
	expect(response.status).toBe(200);
	expect((await response.json()) as HelperResponse).toEqual({
		allowed: true,
		left: before - 1,
		answer: { reply: 'Here.', draft: CHARACTER, missing: [], byHand: [] }
	});
	// The Worker's own instructions, and nothing of who asks.
	const [model, input, options] = run.mock.calls[0];
	expect(model).toBe('openai/gpt-6-luna');
	expect(input.messages[0]).toMatchObject({ role: 'system' });
	expect(input.messages[1]).toEqual({ role: 'user', content: 'Someone with a lamp' });
	expect(options).toMatchObject({
		gateway: { id: 'grim-games-helper', collectLog: false, skipCache: true },
		extraHeaders: { 'cf-aig-allowed-providers': 'openai' }
	});
	expect(JSON.stringify(run.mock.calls)).not.toContain(ADMIN_EMAIL);
});

it('writes with the model chosen, and with the backup when that one does not answer', async () => {
	const device = await admin();
	const haiku = { ...ASK, model: 'haiku' };
	const { response, run } = await ask(device, good, haiku);
	expect(((await response.json()) as HelperResponse).answer.draft).toEqual(CHARACTER);
	const [model, input, options] = run.mock.calls[0];
	expect(model).toBe('anthropic/claude-haiku-5.5');
	expect(input.system?.[0].text).toContain('THE GAME: Werewolf.');
	expect(input.messages).toEqual([{ role: 'user', content: 'Someone with a lamp' }]);
	expect(options.extraHeaders).toEqual({ 'cf-aig-allowed-providers': 'anthropic' });

	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	const before = await left(device);
	const backed = await ask(
		device,
		(model) => {
			if (!model.startsWith('@cf/')) throw new Error('2021: Insufficient credits');
			return good();
		},
		haiku
	);
	expect((await backed.response.json()) as HelperResponse).toEqual({
		allowed: true,
		left: before - 1,
		answer: { reply: 'Here.', draft: CHARACTER, missing: [], byHand: [] },
		backup: true
	});
	const [, second] = backed.run.mock.calls;
	expect(second[0]).toBe('@cf/thinkingmachines/inkling-2-small');
	expect(second[2].gateway).toBeUndefined();
	expect(second[2].extraHeaders).toEqual({ 'x-session-affinity': 'helper-own-game' });
	expect(JSON.stringify(log.mock.calls)).not.toContain('lamp');
});

it('answers nobody who has not said they are 18 or over, and counts nothing', async () => {
	const device = await admin();
	const before = await left(device);
	await device.put('/api/account/adult', { adult: false });
	const { response, run } = await ask(device, good);
	expect(response.status).toBe(403);
	expect(run).not.toHaveBeenCalled();
	expect(await left(device)).toBe(before);
});

it('gives what a model declines to no other model', async () => {
	const device = await admin();
	const before = await left(device);
	const run = vi.fn(async () => ({ stop_reason: 'refusal', content: [] }));
	const { response } = await ask(device, good, { ...ASK, model: 'haiku' }, HELPER_API, run);
	expect(response.status).toBe(422);
	expect(run).toHaveBeenCalledTimes(1);
	expect(await left(device)).toBe(before);
});

// The server has the app's own games and nobody's Library, so a Workshop game comes with the ask.
it('writes for a game from the Library, sent whole, and refuses one it can not read', async () => {
	const device = await admin();
	const library = WEREWOLF;
	const { response, run } = await ask(device, good);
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
	const device = await admin();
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
	const device = await admin();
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
	expect(run.mock.calls[0][0]).toBe('@cf/thinkingmachines/inkling-2-small');
	expect(run.mock.calls[0][2].extraHeaders).toEqual({ 'x-session-affinity': 'helper-translate' });
	// Nothing usable gives the ask back, and a talk isn't a translation.
	expect((await ask(device, () => '{}', body, HELPER_TRANSLATE_API)).response.status).toBe(422);
	expect((await ask(device, said, ASK, HELPER_TRANSLATE_API)).response.status).toBe(400);
	const other = await signedIn('someone@example.com');
	expect((await ask(other, said, body, HELPER_TRANSLATE_API)).response.status).toBe(404);
	expect(await left(device)).toBe(before - 1);
});

it('stops at the month’s asks, and refuses anything that is not one', async () => {
	const device = await admin();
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
