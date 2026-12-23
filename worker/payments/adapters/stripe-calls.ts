/**
 * How both Stripe adapters (stripe.ts, stripe-sales.ts) talk to it: plain HTTP calls, since the
 * few we make don't need Stripe's library, and the check of a notice's signature.
 */
const API = 'https://api.stripe.com/v1';
/** Pinned, so a new default version never changes the answers under us. */
const API_VERSION = '2026-12-16.endive';
/** Stripe's own libraries refuse a signature older than this (docs.stripe.com/webhooks). */
const NOTICE_AGE_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 10_000;

export interface StripeCallSettings {
	/** The secret or restricted API key. */
	key: string;
	/** The webhook endpoint's signing secret (`whsec_...`). */
	noticeSecret: string;
	/** Stands in for the network in tests. */
	send?: (url: string, init: RequestInit) => Promise<Response>;
}

/**
 * Accounts and the Workshop are shared with previews, so what a sandbox sold carries another id
 * and never counts on the live site.
 */
export const stripeId = (key: string): string =>
	/^[a-z]+_live_/.test(key) ? 'stripe' : 'stripe-test';

export interface StripeCall {
	fields?: Record<string, string>;
	/** Two calls with the same key are done once (docs.stripe.com/api/idempotent_requests). */
	idempotencyKey?: string;
	/** The connected account it is made as (docs.stripe.com/connect/authentication). */
	account?: string;
}

export class StripeCalls {
	readonly #settings: StripeCallSettings;

	constructor(settings: StripeCallSettings) {
		this.#settings = settings;
	}

	/** One call to Stripe; undefined when it has no such thing. */
	async ask<T>(
		method: 'GET' | 'POST' | 'DELETE',
		path: string,
		{ fields, idempotencyKey, account }: StripeCall = {}
	): Promise<T | undefined> {
		const send = this.#settings.send ?? ((url, init) => fetch(url, init));
		const response = await send(`${API}${path}`, {
			method,
			headers: {
				Authorization: `Bearer ${this.#settings.key}`,
				'Stripe-Version': API_VERSION,
				...(fields && { 'Content-Type': 'application/x-www-form-urlencoded' }),
				...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
				...(account && { 'Stripe-Account': account })
			},
			body: fields && new URLSearchParams(fields).toString(),
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		if (response.status === 404) return undefined;
		if (!response.ok) {
			// The code says what is wrong; the message can hold what the person typed.
			const { error } = (await response.json().catch(() => ({}))) as {
				error?: { type?: string; code?: string; param?: string };
			};
			const why = [error?.type, error?.code, error?.param].filter(Boolean).join(' ');
			throw new Error(`stripe: ${method} ${path.split(/[/?]/)[1]} ${response.status} ${why}`);
		}
		return (await response.json()) as T;
	}

	/** The `Stripe-Signature` check (docs.stripe.com/webhooks, "Verify webhook signatures manually"). */
	async signed(headers: Headers, body: string, now: number): Promise<boolean> {
		const header = headers.get('Stripe-Signature') ?? '';
		const entries = header.split(',').map((entry) => entry.trim().split('='));
		const at = entries.find(([name]) => name === 't')?.[1] ?? '';
		if (!/^\d+$/.test(at) || Math.abs(now - Number(at) * 1000) > NOTICE_AGE_MS) return false;
		const text = new TextEncoder();
		const key = await crypto.subtle.importKey(
			'raw',
			text.encode(this.#settings.noticeSecret),
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['verify']
		);
		const signed = text.encode(`${at}.${body}`);
		for (const [name, hex] of entries) {
			// Several while a secret is being replaced. `verify` compares in constant time.
			if (name !== 'v1' || !/^[0-9a-f]{64}$/.test(hex ?? '')) continue;
			const bytes = Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16));
			if (await crypto.subtle.verify('HMAC', key, bytes, signed)) return true;
		}
		return false;
	}
}
