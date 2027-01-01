/**
 * Webhooks (Trevor, 2027-01-01, "All three"): addresses of a person's own apps, told when something
 * they could see in the app changes, so the app needn't keep asking. A message says what changed
 * and its id, never a name or anyone's words; the app asks the API for the rest with its key.
 *
 *   GET  /api/account/webhooks              -> WebhooksResponse
 *   POST /api/account/webhooks              WebhookRequest -> CreateWebhookResponse
 *   PUT  /api/account/webhooks/<id>         WebhookRequest -> { info }
 *   POST /api/account/webhooks/<id>/switch  { on } -> { info }
 *   POST /api/account/webhooks/<id>/delete  -> { ok }
 *
 * A signed-in session only, never a key. Messages are signed as Standard Webhooks says, so a
 * library can check them (github.com/standard-webhooks/standard-webhooks, spec/standard-webhooks.md).
 */
import { base64, fromBase64 } from '#lib/core/codes/base64.ts';
import { publicAddress } from '#lib/core/connectors/public-address.ts';
import { readKeyName } from './account-keys.ts';

export const WEBHOOKS_API = '/api/account/webhooks';
export const MAX_WEBHOOKS = 5;
export const MAX_WEBHOOK_ADDRESS = 500;

/** What a webhook can be told of, in the groups its dialog shows them in. */
export const WEBHOOK_EVENT_GROUPS = [
	{ id: 'scheduled', events: ['game.opened', 'game.cancelled', 'game.seat', 'game.new'] },
	{ id: 'workshop', events: ['workshop.issue'] },
	{ id: 'news', events: ['news.post'] }
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENT_GROUPS)[number]['events'][number];
export const WEBHOOK_EVENTS: readonly WebhookEvent[] = WEBHOOK_EVENT_GROUPS.flatMap(
	({ events }): readonly WebhookEvent[] => events
);

/** The ids a message may carry, and nothing else. */
export type WebhookIds =
	{ game: string } | { item: string; issue: number } | { post: string } | { challenge: string };

/** What an address is sent. `webhook.check` asks it to answer with the `challenge` it holds. */
export interface WebhookMessage {
	type: WebhookEvent | 'webhook.check';
	/** When it happened, as ISO 8601. */
	timestamp: string;
	data: WebhookIds;
}

/** How the last message went. */
export interface WebhookResult {
	at: number;
	arrived: boolean;
}

export interface Webhook {
	id: string;
	name: string;
	address: string;
	events: WebhookEvent[];
	on: boolean;
	made: number;
	last: WebhookResult | null;
	/** Turned off by itself, after this much trouble. */
	stopped: 'failing' | 'gone' | null;
}

export interface WebhookRequest {
	name: string;
	address: string;
	events: WebhookEvent[];
}
export interface WebhooksResponse {
	webhooks: Webhook[];
}
/** The secret is shown this once. */
export interface CreateWebhookResponse {
	info: Webhook;
	secret: string;
}

export const readWebhookAddress = (value: unknown, site?: string): string | undefined =>
	publicAddress(value, MAX_WEBHOOK_ADDRESS, site);

export function readWebhookEvents(value: unknown): WebhookEvent[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const events = WEBHOOK_EVENTS.filter((event) => value.includes(event));
	return events.length > 0 && value.every((each) => events.includes(each as WebhookEvent))
		? events
		: undefined;
}

/** A webhook as sent; undefined when any part of it can't be. `site` is the host it was sent to. */
export function readWebhook(
	body: Record<string, unknown> | undefined,
	site?: string
): WebhookRequest | undefined {
	const name = readKeyName(body?.name);
	const address = readWebhookAddress(body?.address, site);
	const events = readWebhookEvents(body?.events);
	return name && address && events ? { name, address, events } : undefined;
}

const SECRET_START = 'whsec_';
export const newWebhookSecret = (): string =>
	SECRET_START + base64(crypto.getRandomValues(new Uint8Array(32)));

/** The headers that sign `body`, sent as message `id` at `seconds` since 1970. */
export async function webhookHeaders(
	secret: string,
	id: string,
	seconds: number,
	body: string
): Promise<Record<string, string>> {
	const key = await crypto.subtle.importKey(
		'raw',
		fromBase64(secret.slice(SECRET_START.length)),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	const signed = new TextEncoder().encode(`${id}.${seconds}.${body}`);
	const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, signed));
	return {
		'webhook-id': id,
		'webhook-timestamp': String(seconds),
		'webhook-signature': `v1,${base64(signature)}`
	};
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** How long after each try that failed the next one is; none after the last. */
const TRY_AGAIN = [MINUTE, 5 * MINUTE, 30 * MINUTE, 2 * HOUR, 6 * HOUR, 12 * HOUR, 24 * HOUR];
/** When to try again after `tries` that failed, or undefined to give the message up. */
export const webhookRetry = (tries: number): number | undefined => TRY_AGAIN[tries - 1];

/** A webhook nothing has reached for this long turns itself off. */
export const WEBHOOK_FAILING_MS = 3 * 24 * HOUR;
/** How long the last result is kept. */
export const WEBHOOK_RESULT_MS = 30 * 24 * HOUR;
