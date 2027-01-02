import { removeSet } from '#lib/features/achievements/share-counts.svelte.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';
import { libraryConverters } from '#lib/features/converters/library-converters.svelte.ts';
import { infoTokenSets } from '#lib/features/info-tokens/info-token-sets.svelte.ts';
import { libraryLaurels } from '#lib/features/laurels/library-laurels.svelte.ts';
import { libraryMotions } from '#lib/features/laurels/library-motions.svelte.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { customModes } from '#lib/features/modes/custom-modes.svelte.ts';
import { customRules } from '#lib/features/modes/custom-rules.svelte.ts';
import { diceSets } from '#lib/features/dice-sets/dice-sets.svelte.ts';
import { nominationClocks } from '#lib/features/nomination-clock/nomination-clocks.svelte.ts';
import { savedTables } from '#lib/features/open-table/saved-tables.svelte.ts';
import { libraryConnectors } from '#lib/features/scripts/library-connectors.svelte.ts';
import { soundPacks } from '#lib/features/sound/sound-packs.svelte.ts';
import { dataPacks } from '#lib/features/word-games/data-packs.svelte.ts';
import { bundles, type Bundle } from '#lib/features/workshop/bundles.svelte.ts';
import { unsubscribe } from '#lib/features/workshop/workshop-library.svelte.ts';
import { libraryThemes } from '#lib/ui/themes/library-themes.svelte.ts';
import {
	achievementsAt,
	artAt,
	backgroundAt,
	bundleAt,
	cardSetAt,
	clockAt,
	tableAt,
	diceAt,
	connectorAt,
	converterAt,
	laurelAt,
	motionAt,
	modeAt,
	soundAt,
	dataAt,
	themeAt
} from './item-files.ts';
import { characterCollections } from './library-collections.svelte.ts';
import type { LibraryContents } from './library-contents.svelte.ts';
import type { DesignerFile } from './mode-items.ts';
import { forgetLanguages } from '#lib/features/workshop/workshop-downloads.svelte.ts';
import { removeScript } from './remove-script.ts';

export function removeMode(mode: DesignerFile): void {
	if (mode.kind === 'game') customGames.remove(mode.id);
	else if (mode.kind === 'special-rule') customRules.remove(mode.id);
	else customModes.remove(mode.id);
}

/** Deletes a collection of the user's own, or stops following its author's. */
export function removeBundle(bundle: Bundle): void {
	if (bundle.item === undefined) bundles.remove(bundle.id);
	else unsubscribe(bundle.item);
}

/** Everything but the Storyteller's own info tokens, which are deleted one by one where made. */
export const removable = (key: string): boolean => !cardSetAt(key)?.own;

/** Deletes the item at `key`, of any kind, as its own Delete does (Select several). */
export async function removeItem(key: string, contents: LibraryContents): Promise<void> {
	const script = contents.script(key);
	if (script) return removeScript(script.listing);
	forgetLanguages(key);
	const saved = contents.character(key);
	if (saved) return savedCharacters.remove(saved.savedId);
	const collection = contents.collection(key);
	if (collection) return characterCollections.delete(collection.id);
	const mode = modeAt(key);
	if (mode) return removeMode(mode);
	const bundle = bundleAt(key);
	if (bundle) return removeBundle(bundle);
	const cards = cardSetAt(key);
	if (cards) {
		if (!cards.own) infoTokenSets.remove(cards.set.id);
		return;
	}
	const connector = connectorAt(key);
	if (connector) return libraryConnectors.remove(connector.item);
	const converter = converterAt(key);
	if (converter) return libraryConverters.remove(converter.id);
	const art = artAt(key);
	if (art) return characterArt.remove(art.id);
	const clock = clockAt(key);
	if (clock) return void (await nominationClocks.remove(clock.id));
	const table = tableAt(key);
	if (table) return void (await savedTables.remove(table.id));
	const dice = diceAt(key);
	if (dice) return void (await diceSets.remove(dice.id));
	const data = dataAt(key);
	if (data) return dataPacks.remove(data.id);
	const sounds = soundAt(key);
	if (sounds) return void (await soundPacks.remove(sounds.id));
	const achievements = achievementsAt(key);
	if (achievements) return removeSet(achievements.id);
	const laurel = laurelAt(key);
	if (laurel) return libraryLaurels.remove(laurel.id);
	const motion = motionAt(key);
	if (motion) return libraryMotions.remove(motion.id);
	const theme = themeAt(key);
	if (theme) return libraryThemes.remove(theme.id);
	const background = backgroundAt(key);
	if (background) return void (await libraryBackgrounds.remove(background.id));
}
