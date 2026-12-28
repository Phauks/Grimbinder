/** New Code's settings while an admin fills them in, and what is still wrong with them. */
import { APP_NAME } from '#lib/core/brand.ts';
import {
	MAX_PROMO_CODES,
	PROMO_WORD,
	readAppPath,
	readPromoSettings,
	type PromoMake,
	type PromoSettings
} from '#lib/core/promo/promo.ts';
import type { Reward, RewardKind } from '#lib/core/promo/rewards.ts';
import { dayKey, startOf } from '#lib/features/schedule/schedule-when.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

export type MakeOf<K extends PromoMake['kind']> = Extract<PromoMake, { kind: K }>;
export const blankMake = {
	separate: (): MakeOf<'separate'> => ({ kind: 'separate', start: '', length: 12, count: 50 }),
	shared: (): MakeOf<'shared'> => ({ kind: 'shared', word: '' })
};

/** The last moment of a day (`YYYY-MM-DD`) on this device, so what ends that day still has it. */
export const endOfDay = (day: string): number => startOf(day, 24 * 60) - 1;
export const startOfDay = (day: string): number => startOf(day, 0);
export const dayOf = (at: number): string => dayKey(new Date(at));

export function blankSettings(now: number): PromoSettings {
	return {
		name: '',
		make: blankMake.separate(),
		gives: [blankReward('pro')],
		choose: false,
		uses: 1,
		who: 'anyone',
		from: startOfDay(dayOf(now)),
		until: null,
		people: null,
		perPerson: 1,
		adult: false,
		tell: true,
		words: {
			heading: t('codes.start.heading'),
			message: '',
			button: t('codes.start.button'),
			doneHeading: t('codes.start.doneHeading'),
			doneMessage: '',
			link: '',
			path: ''
		},
		card: {
			heading: t('codes.start.card', { app: APP_NAME }),
			line: '',
			look: 'light',
			size: 'card',
			logo: true,
			qr: true
		}
	};
}

/** The same settings for a new code, from today; a shared word is one code's alone. */
export function likeSettings(settings: PromoSettings, now: number): PromoSettings {
	const { make, until } = settings;
	return {
		...settings,
		make: make.kind === 'shared' ? blankMake.shared() : make,
		from: startOfDay(dayOf(now)),
		until: until !== null && until > now ? until : null
	};
}

export function blankReward(kind: RewardKind): Reward {
	const blanks: { [K in RewardKind]: Extract<Reward, { kind: K }> } = {
		pro: { kind: 'pro', length: { n: 1, unit: 'month' }, starts: 'open', had: 'after' },
		mark: { kind: 'mark', word: '', length: null },
		items: { kind: 'items', items: [] },
		group: { kind: 'group', code: '', name: '' },
		game: { kind: 'game', id: '', name: '', at: 0 },
		storage: { kind: 'storage', gb: 1, length: null },
		other: { kind: 'other', text: '', how: '' }
	};
	return blanks[kind];
}

export type EditorTab = 'gives' | 'code' | 'limits' | 'card' | 'words';

/** The first thing to put right, and the tab it is on; undefined when the code can be made. */
export function whatsWrong(s: PromoSettings): { tab: EditorTab; words: string } | undefined {
	const wrong = (tab: EditorTab, words: string) => ({ tab, words });
	if (!s.gives.length) return wrong('gives', t('codes.wrong.gives'));
	if (!s.name.trim()) return wrong('code', t('codes.wrong.name'));
	if (s.make.kind === 'shared' && !readPromoSettings({ ...s, make: s.make })) {
		const { length } = s.make.word;
		if (length < PROMO_WORD.min || length > PROMO_WORD.max)
			return wrong('code', t('codes.wrong.word', PROMO_WORD));
	}
	if (s.make.kind === 'separate' && !(s.make.count >= 1 && s.make.count <= MAX_PROMO_CODES))
		return wrong('code', t('codes.wrong.count', { max: MAX_PROMO_CODES }));
	if (s.until !== null && s.until <= s.from) return wrong('limits', t('codes.wrong.dates'));
	if (s.who === 'group' && !s.group) return wrong('limits', t('codes.wrong.group'));
	const { heading, button, doneHeading, link, path } = s.words;
	if (!heading.trim() || !button.trim() || !doneHeading.trim())
		return wrong('words', t('codes.wrong.words'));
	if (link.trim() && !readAppPath(path)) return wrong('words', t('codes.wrong.path'));
	return readPromoSettings(s) ? undefined : wrong('limits', t('codes.wrong.other'));
}
