import { env } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { NARRATOR_VOICE_PATH, PHRASE_MAX } from '../../src/lib/core/voice/narrator-voice.ts';
import { Device } from '../testing/client.ts';
import { BROKEN, made } from '../testing/voice.ts';
import { DAILY_CHARACTERS, type VoiceEnv } from './service.ts';

const voice = env as unknown as VoiceEnv;
const ask = (text: unknown, device = new Device(), id: unknown = 'bella') =>
	device.post(NARRATOR_VOICE_PATH, { voice: id, text });
const heard = async (answer: Response) => new TextDecoder().decode(await answer.arrayBuffer());

it('makes a phrase once, keeps it, and gives everyone after that the same recording', async () => {
	const first = await ask('Werewolf,');
	expect(first.status).toBe(200);
	expect(first.headers.get('Content-Type')).toBe('audio/mpeg');
	expect(await heard(first)).toBe('WEREWOLF,');
	expect(await heard(await ask('Werewolf,'))).toBe('WEREWOLF,');
	// Two games asking at the same moment share one making.
	const together = await Promise.all([ask('open your eyes.'), ask('open your eyes.')]);
	for (const answer of together) expect(await heard(answer)).toBe('OPEN YOUR EYES.');
	expect(made).toEqual(['Werewolf,', 'open your eyes.']);
	// Kept under a hash, so the bucket never holds the words.
	const { objects } = await voice.LINES.list();
	expect(objects).toHaveLength(2);
	for (const { key } of objects) expect(key).toMatch(/^af_bella\/0\.95\/[0-9a-f]{64}\.mp3$/);
	// Asked a moment after another game's was kept, it is not made again.
	const maker = voice.VOICE_MAKER.getByName('maker');
	await maker.make(objects[0].key, { voice: 'bella', text: 'Seer,' });
	expect(made).toHaveLength(2);
});

it('refuses what is not a phrase', async () => {
	for (const text of ['', ' ... ', 7, undefined, 'a'.repeat(PHRASE_MAX + 1)])
		expect((await ask(text)).status).toBe(400);
	expect((await ask('Seer,', new Device(), 'nobody')).status).toBe(400);
	expect((await new Device().fetch(NARRATOR_VOICE_PATH)).status).toBe(405);
});

it('says when a phrase could not be made, keeps nothing, and tries again next time', async () => {
	const before = (await voice.LINES.list()).objects.length;
	expect((await ask(`${BROKEN} phrase`)).status).toBe(503);
	expect((await ask(`${BROKEN} phrase`)).status).toBe(503);
	expect(made.filter((text) => text.startsWith(BROKEN))).toHaveLength(2);
	expect((await voice.LINES.list()).objects).toHaveLength(before);
});

it('makes nothing new past the day’s limit, but still gives what it kept', async () => {
	await ask('Seer,');
	const maker = voice.VOICE_MAKER.getByName('maker');
	const today = new Date().toISOString().slice(0, 10);
	const spend = (day: string) =>
		runInDurableObject(maker, (_, state) =>
			state.storage.kv.put('spent', { day, characters: DAILY_CHARACTERS })
		);
	await spend(today);
	expect((await ask('Bandit,')).status).toBe(503);
	expect((await ask('Seer,')).status).toBe(200);
	// A new day starts again.
	await spend('2026-01-01');
	expect((await ask('Bandit,')).status).toBe(200);
});
