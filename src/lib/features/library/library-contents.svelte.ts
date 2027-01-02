/**
 * Everything the Library holds, as one list: scripts from the Scripts feature's stores,
 * characters from the Character builder's, collections, and the rest from their own stores
 * (item-files.ts). Nothing is copied.
 */
import type { Character, GameData } from '#lib/core/data/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { typeWord } from '#lib/core/data/ruleset/ports.ts';
import { fieldsFromEntry, previewCharacter } from '#lib/core/rules/character-builder.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { profileScripts } from '#lib/features/account/profile-scripts.svelte.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';
import { recentScripts, restoreScripts } from '#lib/features/scripts/current-script.svelte.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { diceSets } from '#lib/features/dice-sets/dice-sets.svelte.ts';
import { nominationClocks } from '#lib/features/nomination-clock/nomination-clocks.svelte.ts';
import { savedTables } from '#lib/features/open-table/saved-tables.svelte.ts';
import { describeSource } from '#lib/features/scripts/saved-scripts.ts';
import {
	localListings,
	profileProvider,
	recentProvider
} from '#lib/features/scripts/script-providers.ts';
import type { Shareable } from '#lib/features/scripts/share-codes.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { itemJson, storeItems } from './item-files.ts';
import { characterCollections } from './library-collections.svelte.ts';
import { characterKey, collectionKey, type LibraryItem } from './library-items.ts';
import { libraryKey } from './library-labels.ts';
import { libraryLabels } from './library-labels.svelte.ts';
import type { ScriptRow } from './ScriptPane.svelte';

export interface Item extends LibraryItem {
	/** One muted line under the name, after its kind. */
	sub: string;
	/** Characters: shown as a badge (names always show as badges). */
	character?: Character;
}

/** Reads what the Library lists from this device, and a signed-in account's own scripts. */
export async function loadLibrary(): Promise<GameData> {
	void restoreScripts();
	void characterArt.load();
	void nominationClocks.load();
	void savedTables.load();
	void diceSets.load();
	void libraryBackgrounds.load();
	if (account.user && profileScripts.status === 'idle') void profileScripts.refresh();
	return loadOfficialData();
}

export class LibraryContents {
	readonly #data: () => GameData | undefined;

	/** `data`: the official characters, once loaded; scripts wait for them. */
	constructor(data: () => GameData | undefined) {
		this.#data = data;
	}

	readonly scripts = $derived.by<(ScriptRow & { haystack: string })[]>(() => {
		const data = this.#data();
		if (!data) return [];
		const profile = account.user ? profileScripts.list : [];
		return localListings({ data, recent: recentScripts.list, profile, describe: describeSource }, [
			recentProvider,
			profileProvider
		]).flatMap((listing) => {
			const identity = listing.identity;
			if (!identity) return [];
			const shareable: Shareable | undefined =
				listing.saved ??
				(listing.target.kind === 'json'
					? { json: listing.target.json, source: listing.target.source }
					: undefined);
			if (!shareable) return [];
			const key = libraryKey(identity);
			// Renamed in the Library: shown by that name, found by both (Trevor, 2026-10-18).
			const renamed = libraryLabels.for(key).name;
			const shown = renamed ? { ...listing, row: { ...listing.row, name: renamed } } : listing;
			const haystack = renamed
				? `${listing.row.haystack} ${foldForSearch(renamed)}`
				: listing.row.haystack;
			return [{ key, haystack, listing: shown, ownName: listing.row.name, shareable }];
		});
	});

	readonly #characters = $derived(
		savedCharacters.list.map((saved) => {
			const fields = fieldsFromEntry(saved.entry);
			return { saved, fields, character: previewCharacter(fields) };
		})
	);

	readonly items = $derived<Item[]>([
		...this.scripts.map((s) => ({
			key: s.key,
			kind: 'script' as const,
			name: s.listing.row.name,
			haystack: s.haystack,
			sub: s.listing.row.author
		})),
		...this.#characters.map(({ saved, fields, character }) => ({
			key: characterKey(saved.savedId),
			kind: 'character' as const,
			name: fields.name,
			haystack: foldForSearch(`${fields.name} ${fields.ability}`),
			// The character type, as the character's own details name it.
			sub: typeWord(rulesetOf({ meta: { ruleset: character.game } }), fields.team).one,
			character
		})),
		...characterCollections.list.map((c) => ({
			key: collectionKey(c.id),
			kind: 'collection' as const,
			name: c.name,
			haystack: foldForSearch(c.name),
			sub: t('library.characterCount', { count: c.characters.length })
		})),
		...storeItems()
	]);

	script(key: string | undefined) {
		return this.scripts.find((s) => s.key === key);
	}
	character(key: string | undefined) {
		return savedCharacters.list.find((saved) => characterKey(saved.savedId) === key);
	}
	collection(key: string | undefined) {
		return characterCollections.list.find((c) => collectionKey(c.id) === key);
	}
	/** The file Download saves for the item at `key`; undefined once it is gone. */
	file(key: string): unknown {
		return this.script(key)?.shareable.json ?? itemJson(key);
	}
}
