/**
 * Info token sets as Library items (Trevor, 2026-12-18: info tokens become Workshop items): the
 * sets added on this device, and the Storyteller's own cards for each game, which they can
 * download or publish as a set. The sets stay in their own store, which the Info tokens page and
 * a game's sheet read; the Library lists them with folders and tags kept under their keys.
 */
import {
	infoTokenSetFile,
	setOfOwnCards,
	type InfoTokenSet
} from '#lib/core/data/info-token-sets.ts';
import { builderRuleset } from '#lib/core/data/game-characters.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { plainText } from '#lib/core/text/rich.ts';
import { customInfoTokens } from '#lib/features/info-tokens/custom-tokens.svelte.ts';
import { infoTokenSets } from '#lib/features/info-tokens/info-token-sets.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { cardSetKey, ownCardsKey, type LibraryItem } from './library-items.ts';

export interface CardSetItem extends LibraryItem {
	kind: 'info-tokens';
	/** One muted line under the name: its game and how many cards it has. */
	sub: string;
	set: InfoTokenSet;
	/** The Storyteller's own cards, edited on the Info tokens page. */
	own: boolean;
}

const gameName = (game: string) => builderRuleset(game).name;

function item(set: InfoTokenSet, own: boolean): CardSetItem {
	return {
		key: own ? ownCardsKey(set.game) : cardSetKey(set.id),
		kind: 'info-tokens',
		name: set.name,
		haystack: foldForSearch(
			[
				set.name,
				set.author ?? '',
				gameName(set.game),
				...set.cards.map((c) => plainText(c.text))
			].join(' ')
		),
		sub: [gameName(set.game), t('info-tokens.setCards', { count: set.cards.length })].join(' · '),
		set,
		own
	};
}

/** The Storyteller's own cards for each game that has any, as sets. */
function ownSets(): InfoTokenSet[] {
	const games = [...new Set(customInfoTokens.list.map((card) => card.game))];
	return games.map((game) =>
		setOfOwnCards(game, t('library.ownCards'), customInfoTokens.forGame(game))
	);
}

/** Every set added on this device, then the Storyteller's own cards. */
export function cardSetItems(): CardSetItem[] {
	return [...infoTokenSets.list.map((s) => item(s, false)), ...ownSets().map((s) => item(s, true))];
}

/** The set behind a Library key, while it is still on this device. */
export function cardSetAt(key: string | undefined): CardSetItem | undefined {
	return key?.startsWith('cards:') || key?.startsWith('own-cards:')
		? cardSetItems().find((i) => i.key === key)
		: undefined;
}

/** The file Download saves: the set as Add takes it back. */
export const cardSetJson = (set: InfoTokenSet): unknown => infoTokenSetFile(set);
