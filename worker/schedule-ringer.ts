/**
 * Rings when a scheduled game's reminders are due (plan M171). The game and who asked to be
 * reminded are in the shared data Worker (worker/schedule.ts), which has no push keys, so this
 * Worker holds one alarm for each game: as it rings it asks the game who to tell and when to
 * look again. It keeps the game's id and nothing else.
 */
import { DurableObject } from 'cloudflare:workers';
import { pushNotice } from './schedule-push.ts';
import { scheduledGame, type ScheduleEnv } from './schedule-routes.ts';

export class ScheduleRinger extends DurableObject<ScheduleEnv> {
	/** The game's reminders changed: ring now, which sends any that are due and sets the next. */
	async look(id: string): Promise<void> {
		await this.ctx.storage.put('id', id);
		await this.ctx.storage.setAlarm(Date.now());
	}

	async alarm(): Promise<void> {
		const id = await this.ctx.storage.get<string>('id');
		const due = id && (await scheduledGame(this.env, id)?.dueReminders(Date.now()));
		// Asked to look again meanwhile: that alarm stays, as this answer may be out of date.
		if ((await this.ctx.storage.getAlarm()) === null) {
			if (due && due.next !== null) await this.ctx.storage.setAlarm(due.next);
			else await this.ctx.storage.deleteAll();
		}
		if (due) await pushNotice(this.env, 'soon', { id, ...due });
	}
}

/** The game `id`'s reminders, or its start, changed. */
export async function ringFor(env: ScheduleEnv, id: string): Promise<void> {
	await env.SCHEDULE_RINGERS.get(env.SCHEDULE_RINGERS.idFromName(id)).look(id);
}
