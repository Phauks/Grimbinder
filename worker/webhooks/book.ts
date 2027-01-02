/**
 * One account's webhooks (core/protocol/account/webhooks.ts), and the messages on their way to
 * them. Named by the account's id, in this Worker, so a preview never sends for the live site.
 * Each message waits here until its address takes it, is tried again less and less often, and is
 * dropped once the account may no longer see what it is about.
 */
import { DurableObject } from 'cloudflare:workers';
import {
	MAX_WEBHOOKS,
	newWebhookSecret,
	WEBHOOK_FAILING_MS,
	WEBHOOK_RESULT_MS,
	webhookRetry,
	type CreateWebhookResponse,
	type Webhook,
	type WebhookEvent,
	type WebhookIds,
	type WebhookRequest
} from '../../src/lib/core/protocol/account/webhooks.ts';
import { userStub } from '../account/objects.ts';
import type { FriendsEnv } from '../friends/routes.ts';
import type { NewsEnv } from '../news/routes.ts';
import { stillSees } from './sees.ts';
import { answersCheck, deliver, type Delivery } from './send.ts';
import { webhookNews } from './tell.ts';

interface KeptWebhook extends Webhook {
	secret: string;
	/** Since when nothing has arrived. */
	failing?: number;
}

interface Waiting {
	hook: string;
	event: WebhookEvent;
	ids: WebhookIds;
	at: number;
	tries: number;
	next: number;
}

/** A moment for what changed to be there when the app asks for it. */
const SEND_AFTER_MS = 2_000;
/** Messages an account may have waiting; more are missed. */
const MAX_WAITING = 200;
/** Messages sent at a time. */
const AT_ONCE = 20;
/** How long messages wait while the account is suspended, before they are looked at again. */
const PAUSED_MS = 60 * 60 * 1000;
const SEND = 'send:';

export class WebhookBook extends DurableObject<FriendsEnv & NewsEnv> {
	/** The account was deleted, perhaps while a new webhook's address was being asked. */
	private forgotten = false;

	private async kept(): Promise<KeptWebhook[]> {
		return (await this.ctx.storage.get<KeptWebhook[]>('hooks')) ?? [];
	}

	private show({ secret, failing, ...hook }: KeptWebhook): Webhook {
		void secret;
		void failing;
		return hook;
	}

	/** Changes one webhook as it is now, which may have changed while its address was asked. */
	private async change(id: string, change: Partial<KeptWebhook>): Promise<KeptWebhook | undefined> {
		const hooks = await this.kept();
		const found = hooks.find((hook) => hook.id === id);
		if (!found) return undefined;
		const next = { ...found, ...change };
		await this.ctx.storage.put(
			'hooks',
			hooks.map((hook) => (hook === found ? next : hook))
		);
		if (next.on !== found.on || next.events !== found.events) await this.followNews();
		if (!next.on) await this.drop(id);
		return next;
	}

	/** Whether News is asked for, kept where News looks. */
	private async followNews(): Promise<void> {
		const account = await this.ctx.storage.get<string>('account');
		if (!account) return;
		const on = (await this.kept()).some((hook) => hook.on && hook.events.includes('news.post'));
		await webhookNews(this.env).want(account, on);
	}

	/** Forgets what is on its way to a webhook. */
	private async drop(id: string): Promise<void> {
		const waiting = await this.ctx.storage.list<Waiting>({ prefix: SEND });
		const its = [...waiting].filter(([, { hook }]) => hook === id).map(([key]) => key);
		for (let i = 0; i < its.length; i += 128) await this.ctx.storage.delete(its.slice(i, i + 128));
	}

	/** In the local e2e server no address is asked, and all of them answer. */
	private async answers(to: { address: string; secret: string }): Promise<boolean> {
		return this.env.OTHER_SITES === 'off' || (await answersCheck(to));
	}

	async list(): Promise<Webhook[]> {
		return (await this.kept()).map((hook) => this.show(hook));
	}

	async add(
		account: string,
		asked: WebhookRequest,
		now: number
	): Promise<CreateWebhookResponse | 'full' | 'no-answer'> {
		if ((await this.kept()).length >= MAX_WEBHOOKS) return 'full';
		const secret = newWebhookSecret();
		if (!(await this.answers({ address: asked.address, secret }))) return 'no-answer';
		if (this.forgotten) return 'no-answer';
		const hooks = await this.kept();
		if (hooks.length >= MAX_WEBHOOKS) return 'full';
		const hook: KeptWebhook = {
			id: crypto.randomUUID(),
			...asked,
			on: true,
			made: now,
			last: null,
			stopped: null,
			secret
		};
		await this.ctx.storage.put({ account, hooks: [...hooks, hook] });
		await this.followNews();
		return { info: this.show(hook), secret };
	}

	/** A new address has to answer before anything goes there. */
	async edit(id: string, asked: WebhookRequest): Promise<Webhook | 'missing' | 'no-answer'> {
		const old = (await this.kept()).find((hook) => hook.id === id);
		if (!old) return 'missing';
		const moved = old.address !== asked.address;
		if (moved && !(await this.answers({ address: asked.address, secret: old.secret })))
			return 'no-answer';
		const next = await this.change(id, {
			...asked,
			...(moved && { last: null, failing: undefined })
		});
		return next ? this.show(next) : 'missing';
	}

	async turn(id: string, on: boolean): Promise<Webhook | 'missing' | 'no-answer'> {
		const old = (await this.kept()).find((hook) => hook.id === id);
		if (!old) return 'missing';
		if (on && !old.on && !(await this.answers(old))) return 'no-answer';
		const next = await this.change(
			id,
			on ? { on, stopped: null, failing: undefined } : { on, stopped: null }
		);
		return next ? this.show(next) : 'missing';
	}

	async remove(id: string): Promise<boolean> {
		const hooks = await this.kept();
		const left = hooks.filter((hook) => hook.id !== id);
		if (left.length === hooks.length) return false;
		await this.ctx.storage.put('hooks', left);
		await this.drop(id);
		await this.followNews();
		return true;
	}

	/** The account is deleted. */
	async forget(): Promise<void> {
		this.forgotten = true;
		const account = await this.ctx.storage.get<string>('account');
		if (account) await webhookNews(this.env).want(account, false);
		await this.ctx.storage.deleteAlarm();
		await this.ctx.storage.deleteAll();
	}

	/** Something happened: each webhook that asks for it gets a message. */
	async tell(event: WebhookEvent, ids: WebhookIds): Promise<void> {
		const hooks = (await this.kept()).filter((hook) => hook.on && hook.events.includes(event));
		if (!hooks.length) return;
		const waiting = await this.ctx.storage.list({ prefix: SEND, limit: MAX_WAITING });
		const now = Date.now();
		for (const { id } of hooks.slice(0, MAX_WAITING - waiting.size)) {
			const message: Waiting = {
				hook: id,
				event,
				ids,
				at: now,
				tries: 0,
				next: now + SEND_AFTER_MS
			};
			await this.ctx.storage.put(`${SEND}msg_${crypto.randomUUID()}`, message);
		}
		await this.ring();
	}

	/** Sets the alarm for the next message, or for when the oldest result is no longer kept. */
	private async ring(): Promise<void> {
		const waiting = await this.ctx.storage.list<Waiting>({ prefix: SEND });
		const times = [
			...[...waiting.values()].map(({ next }) => next),
			...(await this.kept()).flatMap(({ last }) => (last ? [last.at + WEBHOOK_RESULT_MS] : []))
		];
		if (times.length) await this.ctx.storage.setAlarm(Math.min(...times));
	}

	override async alarm(): Promise<void> {
		const now = Date.now();
		const account = await this.ctx.storage.get<string>('account');
		if (!account) return;
		for (const { id, last } of await this.kept())
			if (last && last.at + WEBHOOK_RESULT_MS <= now) await this.change(id, { last: null });
		const waiting = await this.ctx.storage.list<Waiting>({ prefix: SEND });
		const due = [...waiting].filter(([, { next }]) => next <= now).slice(0, AT_ONCE);
		if (due.length) {
			const user = await userStub(this.env, account).profile();
			if (user && !user.suspended) {
				// Asked together, and noted one by one, as each note reads what the last one wrote.
				const went = await Promise.all(due.map((each) => this.send(account, ...each)));
				for (const sent of went) if (sent) await this.note(...sent);
			} else {
				for (const [key, message] of due) {
					if (!user || message.at + WEBHOOK_FAILING_MS <= now) await this.ctx.storage.delete(key);
					else await this.ctx.storage.put(key, { ...message, next: now + PAUSED_MS });
				}
			}
		}
		await this.ring();
	}

	private async send(
		account: string,
		key: string,
		message: Waiting
	): Promise<[string, Waiting, KeptWebhook, Delivery] | undefined> {
		const hook = (await this.kept()).find(({ id }) => id === message.hook);
		if (!hook?.on || !(await stillSees(this.env, account, message.ids))) {
			await this.ctx.storage.delete(key);
			return undefined;
		}
		const went =
			this.env.OTHER_SITES === 'off'
				? 'arrived'
				: await deliver(hook, key.slice(SEND.length), {
						type: message.event,
						timestamp: new Date(message.at).toISOString(),
						data: message.ids
					});
		return [key, message, hook, went];
	}

	private async note(
		key: string,
		message: Waiting,
		sentTo: KeptWebhook,
		went: Delivery
	): Promise<void> {
		const now = Date.now();
		const tries = message.tries + 1;
		const wait = went === 'failed' ? webhookRetry(tries) : undefined;
		if (wait === undefined) await this.ctx.storage.delete(key);
		// One dropped while its address was asked stays dropped.
		else if (await this.ctx.storage.get(key))
			await this.ctx.storage.put(key, { ...message, tries, next: now + wait });
		const hook = (await this.kept()).find(({ id }) => id === message.hook);
		// Turned off, or moved elsewhere, while this was on its way: it says nothing of it now.
		if (!hook?.on || hook.address !== sentTo.address) return;
		const arrived = went === 'arrived';
		const failing = arrived ? undefined : (hook.failing ?? now);
		const stopped =
			went === 'gone'
				? 'gone'
				: failing !== undefined && now - failing >= WEBHOOK_FAILING_MS
					? 'failing'
					: null;
		await this.change(hook.id, {
			last: { at: now, arrived },
			failing,
			stopped,
			...(stopped && { on: false })
		});
	}
}
