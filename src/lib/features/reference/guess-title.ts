import type { Alignment } from '#lib/core/data/index.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { alignmentLabel, alignmentWord } from './game-words.svelte.ts';

/** "Who is evil?", or "Who are the Werewolves?" for a team named as many. */
export function guessTitle(team: Alignment): string {
	const label = alignmentLabel(team);
	return label === t('characters.evil')
		? t('guesses.whoIs', { team: alignmentWord(team) })
		: t('guesses.whoAre', { team: label });
}
