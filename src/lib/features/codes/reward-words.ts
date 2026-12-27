import { AGES } from '#lib/core/ages.ts';
import {
	usesInAll,
	type PromoLook,
	type PromoRefusal,
	type PromoSettings,
	type PromoSummary
} from '#lib/core/promo/promo.ts';
import {
	shownReward,
	type Reward,
	type RewardKind,
	type RewardLength,
	type RewardResult,
	type ShownReward
} from '#lib/core/promo/rewards.ts';
import { whenText } from '#lib/features/schedule/schedule-text.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

export const REWARD_ICONS: Record<RewardKind, IconSlot> = {
	pro: 'gift',
	mark: 'favourite',
	items: 'library',
	group: 'groups',
	game: 'calendarAdd',
	storage: 'data',
	other: 'edit'
};

/** "1 month", "until Mar 31, 2027" or "for good". */
export function lengthWords(length: RewardLength): string {
	if (!length) return t('codes.length.good');
	if ('until' in length) return t('codes.length.until', { date: intl.date(length.until) });
	return t(`codes.length.${length.unit}`, { count: length.n });
}

export const gbWords = (gb: number): string => t('codes.gb', { size: gb });

/** What someone gets, a line each: a reward of several Workshop items is several lines. */
export function rewardLines(reward: ShownReward): string[] {
	switch (reward.kind) {
		case 'pro':
			return [
				reward.length && 'n' in reward.length
					? t('codes.gives.pro', { length: lengthWords(reward.length) })
					: t('codes.gives.proOpen', { length: lengthWords(reward.length) })
			];
		case 'mark':
			return [t('codes.gives.mark', { word: reward.word })];
		case 'items':
			return reward.items.map(({ name }) => name);
		case 'group':
			return [t('codes.gives.group', { name: reward.name })];
		case 'game':
			return [t('codes.gives.game', { name: reward.name })];
		case 'storage':
			return [t('codes.gives.storage', { size: gbWords(reward.gb) })];
		case 'other':
			return [reward.text];
	}
}

/** The line under a reward once the code was used; '' when there is nothing more to say. */
export function resultWords(reward: ShownReward, result: RewardResult): string {
	switch (result.state) {
		case 'done':
			if (reward.kind === 'items') return t('codes.got.library');
			if (reward.kind === 'group' || reward.kind === 'game') return t('codes.got.group');
			return result.until
				? t('codes.got.until', { date: intl.date(result.until) })
				: t('codes.got.good');
		case 'waits':
			return t(
				reward.kind === 'pro' && reward.starts === 'open' ? 'codes.got.opens' : 'codes.got.waits'
			);
		case 'collect':
			return (reward.kind === 'other' && reward.how) || t('codes.got.collect');
		case 'age':
			return t('codes.got.age', { age: AGES['public-games'] });
		default:
			return t(`codes.got.${result.state}`);
	}
}

export function refusalWords(refusal: PromoRefusal, gift?: PromoLook['gift']): string {
	if (refusal === 'not-yet')
		return t('codes.refused.not-yet', { date: intl.date(gift?.from ?? Date.now()) });
	if (refusal === 'age') return t('codes.refused.age', { age: AGES['public-games'] });
	return t(`codes.refused.${refusal}`);
}

/** A reward's settings in a line, for the admin putting a code together. */
export function rewardDetail(reward: Reward): string {
	switch (reward.kind) {
		case 'pro': {
			const length = lengthWords(reward.length);
			return reward.starts === 'open' ? t('codes.detail.open', { length }) : length;
		}
		case 'mark':
			return `${reward.word}, ${lengthWords(reward.length)}`;
		case 'items':
			return reward.items.map(({ name }) => name).join(', ');
		case 'group':
			return reward.name;
		case 'game':
			return `${reward.name}, ${whenText(reward.at)}`;
		case 'storage':
			return `${gbWords(reward.gb)}, ${lengthWords(reward.length)}`;
		case 'other':
			return reward.text;
	}
}

/** Everything a code gives, in a line; "or" between them when people choose one. */
export const givesWords = ({ gives, choose }: Pick<PromoSettings, 'gives' | 'choose'>): string =>
	intl.list(
		gives.flatMap((reward) => rewardLines(shownReward(reward))),
		{ type: choose ? 'disjunction' : 'conjunction' }
	);

/** "41 of 200", or "41" with no limit. */
export function usedWords(promo: PromoSummary): string {
	const most = usesInAll(promo.settings);
	const used = intl.number(promo.used);
	return most === null ? used : t('codes.usedOf', { used, of: intl.number(most) });
}

/** The days it works. */
export const worksWords = ({ from, until }: Pick<PromoSettings, 'from' | 'until'>): string =>
	until === null
		? t('codes.worksFrom', { from: intl.date(from) })
		: t('codes.worksUntil', { from: intl.date(from), until: intl.date(until) });
