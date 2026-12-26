import type { PlanIf, PlanMinutes, SlowPlanView } from '#lib/core/sync/slow-plans.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

const TIMES = {
	15: 'nomination-vote.plan.time.min15',
	60: 'nomination-vote.plan.time.hours1',
	180: 'nomination-vote.plan.time.hours3',
	720: 'nomination-vote.plan.time.hours12'
} as const satisfies Record<Exclude<PlanMinutes, 0>, string>;

/** When a plan happens: before the day ends, or for a nomination before those close. */
export function whenWords(does: 'vote' | 'nominate', minutes: PlanMinutes): string {
	const nominate = does === 'nominate';
	if (minutes === 0)
		return t(nominate ? 'nomination-vote.plan.when.close' : 'nomination-vote.plan.when.dayEnds');
	return t(
		nominate ? 'nomination-vote.plan.when.beforeClose' : 'nomination-vote.plan.when.beforeDayEnds',
		{ time: t(TIMES[minutes]) }
	);
}

const IF_LINES = {
	most: 'nomination-vote.plan.line.most',
	voted: 'nomination-vote.plan.line.voted',
	'not-nominated': 'nomination-vote.plan.line.notNominated'
} as const satisfies Record<PlanIf['kind'], string>;

/** When `plan` happens and on what condition; `voted`'s player comes after it, as a badge. */
export function planLine(plan: SlowPlanView): string {
	if (plan.does === 'answer') return t('nomination-vote.plan.when.asked');
	const when =
		plan.when === 'short'
			? t('nomination-vote.plan.when.short')
			: whenWords(plan.does === 'nominate' ? 'nominate' : 'vote', plan.when);
	return plan.onlyIf ? t(IF_LINES[plan.onlyIf.kind], { when }) : when;
}
