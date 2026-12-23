/**
 * How Workshop items read in the app, shared by Search's table and an item's own page.
 */
import { aiUse, type AiStatement } from '#lib/core/workshop/workshop-ai.ts';
import { recommendedShare, type WorkshopReviews } from '#lib/core/workshop/workshop-reviews.ts';
import { gameOfItem } from './game-item.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { knownGameName } from '#lib/features/modes/game-names.ts';
import { ANY_GAME } from '#lib/core/workshop/workshop-search.ts';
import type { WorkshopItem, WorkshopKind } from '#lib/core/workshop/workshop.ts';
import { sinceUnit } from '#lib/features/friends/friend-rules.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

/** How a kind reads: its icon, and what its count counts. */
interface KindText {
	/** The icon its builder or Library list uses. */
	icon: IconSlot;
	/** What the count counts, as a fact's label ("Cards"); characters when left out. */
	countLabel?: () => string;
	/** The count in words ("9 cards"); characters when left out. */
	countText?: (count: number) => string;
}

const CARDS: Pick<KindText, 'countLabel' | 'countText'> = {
	countLabel: () => t('workshop.fact.cards'),
	countText: (count) => t('info-tokens.setCards', { count })
};

/** Each kind's words and icon, one entry per kind. */
const KIND_TEXT: Readonly<Record<WorkshopKind, KindText>> = {
	game: { icon: 'grimoire' },
	'game-mode': { icon: 'buildMode' },
	'special-rule': { icon: 'specialRule' },
	script: { icon: 'script' },
	character: { icon: 'buildCharacter' },
	collection: { icon: 'players' },
	bundle: {
		icon: 'bundle',
		countLabel: () => t('workshop.fact.items'),
		countText: (count) => t('workshop.itemCount', { count })
	},
	'art-pack': { icon: 'appearance' },
	background: { icon: 'boardSettings' },
	'sound-pack': {
		icon: 'sound',
		countLabel: () => t('workshop.fact.sounds'),
		countText: (count) => t('workshop.soundCount', { count })
	},
	achievements: {
		icon: 'achievement',
		countLabel: () => t('achievements.title'),
		countText: (count) => t('workshop.achievementCount', { count })
	},
	laurel: { icon: 'laurel' },
	'info-tokens': { icon: 'info', ...CARDS },
	theme: { icon: 'appearance' },
	'nomination-clock': { icon: 'timer' },
	connector: { icon: 'connector' }
};

/** Each kind's icon: the one its builder or Library list uses. */
export const kindIcon = (kind: WorkshopKind): IconSlot => KIND_TEXT[kind].icon;

/** How long ago, in one unit: "this hour", "3 days ago". */
export function sinceText(at: number): string {
	const { value, unit } = sinceUnit(at, Date.now());
	return intl.relative(value, unit);
}

/** How an item's reviews went: "91% of 43 reviews recommend it". */
export function reviewSummary(reviews: WorkshopReviews): string {
	const share = recommendedShare(reviews);
	return share === undefined
		? t('workshop.review.none')
		: t('workshop.review.summary', {
				share: intl.number(share, { style: 'percent', maximumFractionDigits: 0 }),
				count: reviews.count
			});
}

/** What an item says about AI: "No AI used", "AI helped create it: words, pictures" or "Not stated". */
export function aiText(ai: AiStatement | undefined): string {
	const use = aiUse(ai);
	if (!ai || use !== 'used') return t(`workshop.ai.${use}`);
	const parts = ai.parts.map((part) => t(`workshop.ai.${part}`).toLocaleLowerCase());
	return t('workshop.ai.madeList', { parts: parts.join(', ') });
}

/** The players an item suits: "7 to 15", one number, or "Any". */
export function playersText(item: WorkshopItem): string {
	if (!item.players) return t('workshop.playersAny');
	return item.players.min === item.players.max
		? intl.number(item.players.min)
		: t('workshop.players', { min: item.players.min, max: item.players.max });
}

/**
 * A game's name: a game the app has, else a Workshop game among `games`, else its id. Empty
 * for none.
 */
export function gameName(game: string | undefined, games: readonly WorkshopItem[]): string {
	if (!game) return '';
	return knownGameName(gameOfItem(game)) ?? games.find((g) => g.id === game)?.name ?? game;
}

/** A game category's name: its game's, or "Any game" for `ANY_GAME`. */
export function categoryName(game: string, games: readonly WorkshopItem[]): string {
	return game === ANY_GAME ? t('workshop.categories.anyGame') : gameName(game, games);
}

/** A character type in its game's own words ("Villager"); the engine's id when unknown. */
export function typeName(game: string | undefined, type: string): string {
	const rule = game ? rulesetById(gameOfItem(game))?.types.find((t) => t.id === type) : undefined;
	return rule?.one ?? type;
}

/** What an item's count counts: an info token set's cards, a sound pack's sounds, else characters. */
export function countLabel(kind: WorkshopKind): string {
	return KIND_TEXT[kind].countLabel?.() ?? t('library.characters');
}

/** An item's count in words: "9 cards", "12 characters". */
export function countText(kind: WorkshopKind, count: number): string {
	return KIND_TEXT[kind].countText?.(count) ?? t('library.characterCount', { count });
}
