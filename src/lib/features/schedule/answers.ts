/**
 * Going, Maybe or Can't go (plan M240): the choices a game's page and its row in Coming up
 * offer, and what picking one does.
 */
import type { ScheduleChange, ScheduleRole } from '#lib/core/schedule/schedule.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { hearOfGames, scheduleApi } from './schedule-api.ts';

export type Answer = 'going' | 'maybe' | 'declined';

/** The answer the account has given, '' for none. Waiting for a seat counts as going. */
export function answerOf(role: ScheduleRole | undefined): Answer | '' {
	if (role === 'going' || role === 'waiting') return 'going';
	return role === 'maybe' || role === 'declined' ? role : '';
}

/** With no seat for someone new, Going is the waiting list (plan M171). */
export function answerOptions(
	role: ScheduleRole | undefined,
	full: boolean,
	waitingKey: 'schedule.waitingList' | 'schedule.waitlist' = 'schedule.waitingList'
) {
	const waits = role === 'waiting' || (full && role !== 'going');
	return [
		{ value: 'going' as Answer, label: t(waits ? waitingKey : 'schedule.going') },
		{ value: 'maybe' as Answer, label: t('schedule.maybe') },
		{ value: 'declined' as Answer, label: t('schedule.declined') }
	];
}

/** Gives an answer, or takes it back (''). Someone who might come hears of the game. */
export async function giveAnswer(
	id: string,
	answer: Answer | '',
	full: boolean
): Promise<ScheduleChange> {
	const change =
		answer === '' || answer === 'going'
			? await scheduleApi.going(id, answer === 'going', full)
			: await scheduleApi.answer(id, answer);
	if (change.ok && (answer === 'going' || answer === 'maybe')) {
		void hearOfGames().catch(() => {});
	}
	return change;
}
