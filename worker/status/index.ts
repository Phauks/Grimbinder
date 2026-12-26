/**
 * The public status page (M207; Trevor, 2026-12-26, who picked "A: Day by day"). A Worker of its
 * own on an address of its own, so it answers when the app's server doesn't. Every minute it checks
 * the site from outside (check.ts), keeps what went wrong in one object, and shows it to anyone
 * (page.ts). It runs on Cloudflare too, so an outage of all of Cloudflare can take it down as well.
 */
import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';
import regular from '@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-400-normal.woff2';
import bold from '@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-600-normal.woff2';
import {
	afterCheck,
	changeProblem,
	type Problem,
	type ProblemChange,
	type StatusCheck,
	type StatusRecord
} from '../../src/lib/core/status/status.ts';
import { checkSite } from './check.ts';
import { statusPage } from './page.ts';

const KEY = 'record';

/** What the checks found. There is one, named `all`. */
export class StatusBook extends DurableObject {
	async read(): Promise<StatusRecord | undefined> {
		return this.ctx.storage.get<StatusRecord>(KEY);
	}

	async add(check: StatusCheck): Promise<void> {
		await this.ctx.storage.put(KEY, afterCheck(await this.read(), check));
	}

	/** Whether there was such a problem to change. */
	async change(change: ProblemChange): Promise<boolean> {
		const record = await this.read();
		const changed = record && changeProblem(record, change, Date.now());
		if (changed) await this.ctx.storage.put(KEY, changed);
		return !!changed;
	}
}

export interface StatusEnv {
	STATUS_BOOK: DurableObjectNamespace<StatusBook>;
}

const book = (env: StatusEnv) => env.STATUS_BOOK.get(env.STATUS_BOOK.idFromName('all'));

/** What the app's server asks for admins (worker/admin-site-status.ts), by its service binding only. */
export class StatusDesk extends WorkerEntrypoint<StatusEnv> {
	async problems(): Promise<Problem[]> {
		const record = (await book(this.env).read()) as StatusRecord | undefined;
		return record?.problems ?? [];
	}

	async change(change: ProblemChange): Promise<boolean> {
		return book(this.env).change(change);
	}
}

const FONTS: Record<string, ArrayBuffer> = { '/400.woff2': regular, '/600.woff2': bold };

const headers = {
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'no-referrer',
	'Strict-Transport-Security': 'max-age=31536000'
};

/** What was last read, kept a few seconds: when the site is down, everyone comes here at once. */
const FRESH_MS = 10_000;
let last: { record: StatusRecord | undefined; readAt: number } | undefined;

async function read(env: StatusEnv): Promise<StatusRecord | undefined> {
	if (!last || Date.now() - last.readAt > FRESH_MS) {
		last = { record: (await book(env).read()) as StatusRecord | undefined, readAt: Date.now() };
	}
	return last.record;
}

/** The reader's time zone, as Cloudflare tells it; nothing keeps it. */
function zoneOf(request: Request): string {
	const zone = request.cf?.timezone;
	if (typeof zone !== 'string') return 'UTC';
	try {
		new Intl.DateTimeFormat('en-US', { timeZone: zone });
		return zone;
	} catch {
		return 'UTC';
	}
}

export default {
	async fetch(request, env): Promise<Response> {
		const { pathname } = new URL(request.url);
		const font = FONTS[pathname];
		if (font) {
			return new Response(font, {
				headers: {
					...headers,
					'Content-Type': 'font/woff2',
					'Cache-Control': 'public, max-age=31536000, immutable'
				}
			});
		}
		if (pathname !== '/') return new Response('Not found', { status: 404, headers });
		const nonce = crypto.randomUUID();
		return new Response(statusPage(await read(env), Date.now(), zoneOf(request), nonce), {
			headers: {
				...headers,
				'Content-Type': 'text/html; charset=utf-8',
				'Cache-Control': 'no-store',
				'Content-Security-Policy': [
					"default-src 'none'",
					"font-src 'self'",
					'img-src data:',
					"connect-src 'self'",
					`style-src 'nonce-${nonce}'`,
					`script-src 'nonce-${nonce}'`,
					"base-uri 'none'",
					"form-action 'none'",
					"frame-ancestors 'none'"
				].join('; ')
			}
		});
	},

	async scheduled(_controller, env): Promise<void> {
		await book(env).add(await checkSite(Date.now()));
	}
} satisfies ExportedHandler<StatusEnv>;
