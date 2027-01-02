/**
 * Guards stored data: every Durable Object holds accounts, reports, rooms or the like,
 * and wrangler deletes a class's storage when a migration lists it in `deleted_classes` or
 * when a deploy drops a class that earlier migrations created. So the config only
 * grows, except for the classes in `deleted`.
 *
 * KEPT lists what beta carries. Adding a Durable Object means adding it here as well; nothing
 * here is ever removed or renamed without Trevor's say-so, because that wipes its data.
 */
import { existsSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const KEPT = {
	bindings: {
		ROOMS: 'Room',
		SHARED_SCRIPTS: 'SharedScript',
		ACCOUNT_USERS: 'AccountUser',
		ACCOUNT_EMAILS: 'AccountEmail',
		ACCOUNT_NAMES: 'AccountName',
		REPORTS: 'ReportBox',
		RECAPS: 'SharedRecap',
		LIVE_GAMES: 'LiveGameIndex',
		PUSH_KEYS: 'PushKeyStore',
		FRIEND_BOOKS: 'FriendBook',
		FRIEND_GROUPS: 'FriendGroup',
		ROOM_TRANSCRIBERS: 'RoomTranscriber',
		ACCOUNT_LINES: 'AccountLine',
		SCHEDULE_RINGERS: 'ScheduleRinger',
		DISCORD_GROUPS: 'DiscordGroup',
		DISCORD_SERVERS: 'DiscordServerGroups',
		APP_LINES: 'AppLine',
		ITEM_DRAFTS: 'ItemDraft',
		VOICE_CHANNELS: 'VoiceChannel',
		WEBHOOK_BOOKS: 'WebhookBook',
		WEBHOOK_NEWS: 'WebhookNews'
	} as Record<string, string>,
	migrationTags: [
		'v1',
		'v2',
		'v3',
		'v4',
		'v5',
		'v6',
		'v7',
		'v8',
		'v9',
		'v10',
		'v11',
		'v12',
		'v13',
		'v14',
		'v15',
		'v16',
		'v17',
		'v18',
		'v19',
		'v20',
		'v21'
	],
	// The only classes ever deleted, each on Trevor's word: ScriptMirror, 2026-12-25.
	deleted: { v17: ['ScriptMirror'] }
};

type Binding = { name: string; class_name: string };
type Migration = { tag: string; [step: string]: unknown };
type Config = {
	durable_objects?: { bindings?: Binding[] };
	migrations?: Migration[];
	previews?: { durable_objects?: { bindings?: Binding[] } };
};

const text = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
const { config, error } = ts.parseConfigFileTextToJson('wrangler.jsonc', text);
const wrangler = config as Config;

const bindingMap = (bindings: Binding[] = []) =>
	Object.fromEntries(bindings.map((b) => [b.name, b.class_name]));

describe('wrangler.jsonc keeps every Durable Object and its data', () => {
	it('parses', () => {
		expect(error).toBeUndefined();
	});

	it('production keeps every binding on its class', () => {
		expect(bindingMap(wrangler.durable_objects?.bindings)).toMatchObject(KEPT.bindings);
	});

	it('previews keep every binding on its class', () => {
		expect(bindingMap(wrangler.previews?.durable_objects?.bindings)).toMatchObject(KEPT.bindings);
	});

	it('keeps every migration tag, in order, and only adds after them', () => {
		const tags = (wrangler.migrations ?? []).map((m) => m.tag);
		expect(tags.slice(0, KEPT.migrationTags.length)).toEqual(KEPT.migrationTags);
	});

	it('deletes only the classes Trevor said to', () => {
		const deleting = (wrangler.migrations ?? []).filter((m) => 'deleted_classes' in m);
		expect(Object.fromEntries(deleting.map((m) => [m.tag, m.deleted_classes]))).toEqual(
			KEPT.deleted
		);
	});

	it('every bound class is created by a migration', () => {
		const created = new Set(
			(wrangler.migrations ?? []).flatMap((m) => [
				...((m.new_sqlite_classes as string[] | undefined) ?? []),
				...((m.new_classes as string[] | undefined) ?? [])
			])
		);
		for (const name of Object.values(KEPT.bindings)) expect(created, name).toContain(name);
	});

	it('KEPT lists every Durable Object the config binds', () => {
		expect(Object.keys(bindingMap(wrangler.durable_objects?.bindings)).sort()).toEqual(
			Object.keys(KEPT.bindings).sort()
		);
	});
});

// The shared data Worker holds accounts, share codes and reports (wrangler.data.jsonc, Trevor 2026-10-19),
// each account's friends (plan F1, 2026-10-29) and groups (plan F6, 2026-10-31), and the admins'
// game history (Trevor, 2026-11-12), the Workshop (Trevor, 2026-12-17) and scheduled games
// (plan M117, Trevor 2026-12-18), messages between accounts (Trevor, 2026-12-22), the forum
// (Trevor, 2026-12-23), questions about rulings (plan M159, Trevor 2026-12-23), the codes
// admins hand out (plan M216, Trevor 2026-12-27) and their surveys (plan M222, Trevor 2026-12-31).
const DATA_KEPT = {
	bindings: {
		ACCOUNT_USERS: 'AccountUser',
		ACCOUNT_EMAILS: 'AccountEmail',
		ACCOUNT_NAMES: 'AccountName',
		SHARED_SCRIPTS: 'SharedScript',
		REPORTS: 'ReportBox',
		FRIEND_BOOKS: 'FriendBook',
		ACCOUNT_DIRECTORY: 'AccountDirectory',
		FRIEND_GROUPS: 'FriendGroup',
		GAME_LEDGER: 'GameLedger',
		WORKSHOPS: 'Workshop',
		SCHEDULED_GAMES: 'ScheduledGame',
		SCHEDULE_LISTS: 'ScheduleList',
		ACCOUNT_CHATS: 'AccountChatRoom',
		RULING_DESKS: 'RulingDesk',
		RULING_QUESTIONS: 'RulingQuestionBox',
		RULING_POOLS: 'RulingPool',
		FORUMS: 'Forum',
		PROMOS: 'PromoBook',
		SURVEYS: 'SurveyBook'
	} as Record<string, string>,
	migrationTags: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9', 'v10', 'v11', 'v12', 'v13']
};

const dataText = readFileSync(new URL('../wrangler.data.jsonc', import.meta.url), 'utf8');
const dataParsed = ts.parseConfigFileTextToJson('wrangler.data.jsonc', dataText);
const dataConfig = dataParsed.config as Config;

describe('wrangler.data.jsonc keeps every shared object and its data', () => {
	it('parses', () => {
		expect(dataParsed.error).toBeUndefined();
	});

	it('keeps every binding on its class, and binds nothing else', () => {
		expect(bindingMap(dataConfig.durable_objects?.bindings)).toEqual(DATA_KEPT.bindings);
	});

	it('keeps every migration tag and never deletes a class', () => {
		const migrations = dataConfig.migrations ?? [];
		const tags = migrations.map((m) => m.tag);
		expect(tags.slice(0, DATA_KEPT.migrationTags.length)).toEqual(DATA_KEPT.migrationTags);
		expect(migrations.filter((m) => 'deleted_classes' in m)).toEqual([]);
	});
});

// The voice Worker keeps only the day's count (worker/voice/service.ts), but the app's deploy
// fails without the Worker its `VOICE` binding names.
const voiceText = readFileSync(new URL('../wrangler.voice.jsonc', import.meta.url), 'utf8');
const voiceConfig = ts.parseConfigFileTextToJson('wrangler.voice.jsonc', voiceText)
	.config as Config & { name: string; containers: { class_name: string; image: string }[] };

describe('wrangler.voice.jsonc is the Worker the app asks for its narrator’s voice', () => {
	it('has the name the app binds', () => {
		const services = (config as { services: { binding: string; service: string }[] }).services;
		expect(services.find((s) => s.binding === 'VOICE')?.service).toBe(voiceConfig.name);
	});

	it('runs its container on the object that makes phrases', () => {
		expect(bindingMap(voiceConfig.durable_objects?.bindings)).toEqual({
			VOICE_MAKER: 'VoiceMaker'
		});
		expect(voiceConfig.containers.map((c) => c.class_name)).toEqual(['VoiceMaker']);
		expect(existsSync(new URL(`../${voiceConfig.containers[0].image}`, import.meta.url))).toBe(
			true
		);
	});
});
