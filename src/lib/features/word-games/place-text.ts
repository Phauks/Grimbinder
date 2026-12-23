/** What a game of places' screens say of its roles and how a round ended, in its file's words. */
import type { PlaceTableView } from '#lib/core/word-games/place-party.ts';
import { outsideRole, type PlaceRules } from '#lib/core/word-games/place-rules.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** The one who doesn't know the place, in a sentence: “the Spy”. */
export function calledOutside(rules: PlaceRules): string {
	const role = outsideRole(rules);
	return role.called ?? role.one;
}

/** How the round ended. */
export function placeEndText(rules: PlaceRules, { players, end, odd }: PlaceTableView): string {
	if (!end || odd === undefined) return '';
	const name = players[odd] ?? '';
	const role = calledOutside(rules);
	switch (end.outcome) {
		case 'framed':
			return t('word-games.placeOutcome.framed', {
				name,
				role,
				accused: players[end.accused ?? -1] ?? ''
			});
		case 'missed':
			return end.guess
				? t('word-games.placeOutcome.missed', { name, role, guess: end.guess })
				: t('word-games.placeOutcome.unnamed', { name, role });
		default:
			return t(`word-games.placeOutcome.${end.outcome}`, { name, role });
	}
}
