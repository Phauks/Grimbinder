import type { ShownReward } from '#lib/core/promo/rewards.ts';
import type { LiveSurvey } from '#lib/core/surveys/survey.ts';
import { rewardLines } from '#lib/features/codes/reward-words.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** What finishing gives, in a few words: "Playtester by your name", or "2 gifts". */
export function giftWords(gives: readonly ShownReward[]): string {
	const lines = gives.flatMap(rewardLines);
	return lines.length === 1 ? lines[0] : t('surveys.gifts', { count: lines.length });
}

/** "3 questions, then 1 month of Pro", for whoever hasn't begun. */
export function offerWords({ questions, gives }: Pick<LiveSurvey, 'questions' | 'gives'>): string {
	const count = t('surveys.questions', { count: questions.length });
	return gives.length ? t('surveys.forGift', { questions: count, gift: giftWords(gives) }) : count;
}
