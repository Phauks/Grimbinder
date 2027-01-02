/**
 * The accounts whose webhooks want News, and the posts they are still to hear of. A post's time
 * may be ahead (core/news/news.ts), so an alarm rings when it comes.
 */
import { DurableObject } from 'cloudflare:workers';
import type { FriendsEnv } from '../friends/routes.ts';
import { readPosts } from '../news/posts.ts';
import type { NewsEnv } from '../news/routes.ts';
import { tellWebhooks } from './tell.ts';

const WANTS = 'wants:';
const POST = 'post:';
/** Accounts told at a time. */
const AT_ONCE = 50;

export class WebhookNews extends DurableObject<FriendsEnv & NewsEnv> {
	async want(account: string, on: boolean): Promise<void> {
		if (on) await this.ctx.storage.put(WANTS + account, true);
		else await this.ctx.storage.delete(WANTS + account);
	}

	/** A post that wasn't live before was saved: it is told of at `at`, or not when that is null. */
	async saved(post: string, at: number | null): Promise<void> {
		if (at === null) await this.ctx.storage.delete(POST + post);
		else await this.ctx.storage.put(POST + post, at);
		await this.ring();
	}

	private async ring(): Promise<void> {
		const times = [...(await this.ctx.storage.list<number>({ prefix: POST })).values()];
		if (times.length) await this.ctx.storage.setAlarm(Math.min(...times));
		else await this.ctx.storage.deleteAlarm();
	}

	override async alarm(): Promise<void> {
		const now = Date.now();
		const waiting = await this.ctx.storage.list<number>({ prefix: POST });
		const live = this.env.BUILD_FILES ? await readPosts(this.env.BUILD_FILES) : [];
		for (const [key, at] of waiting) {
			if (at > now) continue;
			const post = key.slice(POST.length);
			await this.ctx.storage.delete(key);
			const time = live.find(({ id }) => id === post)?.at;
			if (time === undefined || time === null || time > now) continue;
			const wants = await this.ctx.storage.list({ prefix: WANTS });
			const people = [...wants.keys()].map((each) => each.slice(WANTS.length));
			for (let i = 0; i < people.length; i += AT_ONCE)
				await tellWebhooks(this.env, people.slice(i, i + AT_ONCE), 'news.post', { post });
		}
		await this.ring();
	}
}
