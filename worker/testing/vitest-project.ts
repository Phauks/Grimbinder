/**
 * The Vitest project that runs `worker/**\/*.test.ts` inside workerd, Cloudflare's own runtime
 * (developers.cloudflare.com/workers/testing/vitest-integration/). Its bindings are read from
 * wrangler.jsonc, wrangler.data.jsonc, wrangler.voice.jsonc and wrangler.status.jsonc, so a Durable
 * Object added there is here too. Nothing reaches Cloudflare: every binding is a local copy, empty at the start of each test file.
 */
import { existsSync, readFileSync } from 'node:fs';
import { cloudflareTest } from '@cloudflare/vitest-plugin';
import ts from 'typescript';
import type { TestProjectConfiguration } from 'vitest/config';

interface Wrangler {
	compatibility_date: string;
	durable_objects: { bindings: { name: string; class_name: string }[] };
	r2_buckets?: { binding: string }[];
	kv_namespaces?: { binding: string }[];
	ratelimits?: { name: string; namespace_id: string; simple: { limit: number; period: 10 | 60 } }[];
}

function wrangler(file: string): Wrangler {
	const text = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
	const { config, error } = ts.parseConfigFileTextToJson(file, text);
	if (error) throw new Error(`${file} can't be read`);
	return config as Wrangler;
}

const app = wrangler('wrangler.jsonc');
const data = wrangler('wrangler.data.jsonc');
const voice = wrangler('wrangler.voice.jsonc');
const status = wrangler('wrangler.status.jsonc');

/** Miniflare's `kCurrentWorker`: a service binding to the Worker that holds it. */
const SAME_WORKER = Symbol.for('miniflare.kCurrentWorker') as unknown as string;

export const workerTests: TestProjectConfiguration = {
	plugins: [
		cloudflareTest({
			main: './worker/testing/worker.ts',
			miniflare: {
				compatibilityDate: app.compatibility_date,
				// As Wrangler reads them (the transcriber's Opus encoder, the picture checker's model).
				modulesRules: [
					{ type: 'CompiledWasm', include: ['**/*.wasm'] },
					{ type: 'Data', include: ['**/*.bin', '**/*.jpg', '**/*.webp', '**/*.woff2'] }
				],
				durableObjects: Object.fromEntries(
					[app, data, voice, status]
						.flatMap((worker) => worker.durable_objects.bindings)
						.map((b) => [b.name, { className: b.class_name, useSQLite: true }])
				),
				r2Buckets: [app, data, voice]
					.flatMap((worker) => worker.r2_buckets ?? [])
					.map((b) => b.binding),
				kvNamespaces: (app.kv_namespaces ?? []).map((b) => b.binding),
				ratelimits: Object.fromEntries((app.ratelimits ?? []).map((r) => [r.name, r])),
				serviceBindings: {
					DATA: { name: SAME_WORKER, entrypoint: 'DataService' },
					PICTURES: { name: SAME_WORKER, entrypoint: 'PictureChecker' },
					VOICE: { name: SAME_WORKER, entrypoint: 'VoiceService' },
					STATUS: { name: SAME_WORKER, entrypoint: 'StatusDesk' },
					// The app's own data files, which a published file is checked against.
					ASSETS: (request) => {
						const file = new URL(`../../static${new URL(request.url).pathname}`, import.meta.url);
						return existsSync(file)
							? new Response(readFileSync(file))
							: new Response('Not found', { status: 404 });
					}
				},
				bindings: {
					ENVIRONMENT: 'test',
					// Named in Cloudflare (team.test.ts); the admins below go on the list as they come.
					OWNER_EMAILS: 'owner-1@example.com,owner-2@example.com',
					// One for most tests, and more for those that sign in often (5 codes an hour each).
					ADMIN_EMAILS: ['admin', ...Array.from({ length: 10 }, (_, n) => `admin-${n + 1}`)]
						.map((name) => `${name}@example.com`)
						.join(','),
					// Local sign-in shows its code, so admins count only with this (admins.ts).
					ADMINS_TRUST_PREVIEW_SIGN_IN: 'on',
					OTHER_SITES: 'off',
					// Streaming a game (room-stream.ts).
					STREAM_VIEW: 'on',
					// The pretend one, which takes no money (payments/adapters/practice.ts).
					PAYMENT_PROVIDER: 'practice-test',
					// The Discord bot; the tests that use it answer for Discord (discord/discord.test.ts).
					DISCORD_APP_ID: '1000',
					DISCORD_CLIENT_SECRET: 'test-only',
					DISCORD_BOT_TOKEN: 'test-only'
				}
			}
		})
	],
	// A file's first test also waits for its Worker to start, which on a busy machine takes seconds.
	test: { name: 'worker', include: ['worker/**/*.test.ts'], testTimeout: 15_000 }
};
