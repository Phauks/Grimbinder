/**
 * How Workshop items read in the app, shared by Search's table and an item's own page.
 */
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import type { WorkshopItem, WorkshopKind } from '#lib/core/workshop/workshop.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

/** Each kind's icon: the one its builder or Library list uses. */
export const KIND_ICON: Record<WorkshopKind, IconSlot> = {
	game: 'grimoire',
	'game-mode': 'buildMode',
	'special-rule': 'specialRule',
	script: 'script',
	character: 'buildCharacter',
	collection: 'players',
	'art-pack': 'appearance',
	background: 'boardSettings',
	'sound-pack': 'sound',
	achievements: 'achievement',
	laurel: 'laurel',
	'info-tokens': 'info',
	connector: 'connector'
};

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
	return rulesetById(game)?.name ?? games.find((g) => g.id === game)?.name ?? game;
}

/** A character type in its game's own words ("Villager"); the engine's id when unknown. */
export function typeName(game: string | undefined, type: string): string {
	const rule = game ? rulesetById(game)?.types.find((t) => t.id === type) : undefined;
	return rule?.one ?? type;
}

/** What an item's count counts: an info token set's cards, else characters. */
export function countLabel(kind: WorkshopKind): string {
	if (kind === 'info-tokens') return t('workshop.fact.cards');
	if (kind === 'sound-pack') return t('workshop.fact.sounds');
	return kind === 'achievements' ? t('achievements.title') : t('library.characters');
}

/** An item's count in words: "9 cards", "12 characters". */
export function countText(kind: WorkshopKind, count: number): string {
	return kind === 'info-tokens'
		? t('info-tokens.setCards', { count })
		: t('library.characterCount', { count });
}
