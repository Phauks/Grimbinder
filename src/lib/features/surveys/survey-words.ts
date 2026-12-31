import type { ShownReward } from '#lib/core/promo/rewards.ts';
import type { LiveSurvey, SurveyWhen } from '#lib/core/surveys/survey.ts';
import { rewardLines } from '#lib/features/codes/reward-words.ts';
import { pageName } from '#lib/features/shell/page-names.ts';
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

/** When a survey shows, in a line for its admins. */
export function whenWords(when: SurveyWhen): string {
	if (when.kind === 'any') return t('surveys.when.any');
	if (when.kind === 'page')
		return t('surveys.line.page', { page: pageLabel(when.page), count: when.seconds });
	const did = t(`surveys.did.${when.did}`);
	if (when.first) return t('surveys.line.first', { did });
	return when.times > 1
		? t('surveys.line.times', { count: when.times, did })
		: t('surveys.line.did', { did });
}

/** A page a survey can follow, by its name; Home is at the address of the app itself. */
export function pageLabel(address: string): string {
	const name = address === '/' ? 'shell.navHome' : pageName(address);
	return name ? t(name) : address;
}
