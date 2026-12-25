// The Library's games, which what is read here may name.
import '#lib/features/modes/custom-games.svelte.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';
import type { CharacterFields } from '#lib/core/rules/character-builder.ts';
import { characterEntry } from '#lib/core/rules/character-builder.ts';
import {
	emptyCharacterDraft,
	parseCharacterDraft,
	withGameType,
	type CharacterDraft
} from './draft.ts';
import { DEFAULT_GAME } from '#lib/core/data/game-characters.ts';
import {
	parseSavedCharacters,
	SAVED_CHARACTERS_VERSION,
	type SavedCharacter
} from './saved-characters.ts';

const CHARACTER_DRAFT_KEY = 'grim-games:character-builder';
export const SAVED_CHARACTERS_KEY = 'grim-games:characters';

/**
 * A character being built. The Character builder page keeps its draft on this device on every
 * change; the builder opened over another page (a modal) keeps one only while it is open.
 */
export class CharacterBuilderDraft {
	#key: string | undefined;
	#draft = $state<CharacterDraft>(emptyCharacterDraft());

	/** With a storage key, read from and saved to the device; without, starts from `initial`. */
	constructor(key?: string, initial?: CharacterDraft) {
		this.#key = key;
		this.#draft = key ? readParsed(key, parseCharacterDraft) : (initial ?? emptyCharacterDraft());
	}

	get current(): CharacterDraft {
		return this.#draft;
	}

	#set(next: CharacterDraft): void {
		this.#draft = next;
		if (this.#key) writeStored(this.#key, next);
	}

	update(change: Partial<CharacterFields>): void {
		this.#set({ ...this.#draft, fields: { ...this.#draft.fields, ...change } });
	}

	/** Sets every field at once, such as one a change leaves out. */
	setFields(fields: CharacterFields): void {
		this.#set({ ...this.#draft, fields });
	}

	/** Clears a field that can be absent (night positions, setup, rules). */
	unset(key: 'firstNight' | 'otherNight' | 'setup' | 'rules'): void {
		const fields = { ...this.#draft.fields };
		delete fields[key];
		this.#set({ ...this.#draft, fields });
	}

	/** Builds for another game; the type becomes one of its own when the game has no such type. */
	setGame(game: string): void {
		const next: CharacterDraft = {
			...this.#draft,
			fields: withGameType(this.#draft.fields, game)
		};
		if (game === DEFAULT_GAME) delete next.game;
		else next.game = game;
		this.#set(next);
	}

	setEditing(savedId: string | undefined): void {
		const next = { ...this.#draft, editing: savedId };
		if (!savedId) delete next.editing;
		this.#set(next);
	}

	replace(draft: CharacterDraft): void {
		this.#set(draft);
	}

	/** Starts a new character for the same game, its name not one of `taken`. */
	clear(taken: Iterable<string> = []): void {
		this.#set(emptyCharacterDraft(taken, this.#draft.game));
	}
}

export const characterBuilderDraft = new CharacterBuilderDraft(CHARACTER_DRAFT_KEY);

/** The names of this device's saved characters, which a new character's name avoids. */
export function savedCharacterNames(): string[] {
	return savedCharacters.list.flatMap((c) =>
		typeof c.entry.name === 'string' ? [c.entry.name] : []
	);
}

function newSavedId(): string {
	return (
		globalThis.crypto?.randomUUID?.() ??
		`c${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
	);
}

/** Characters made in the Character builder, on this device. */
class SavedCharacterList {
	#list = $state.raw<SavedCharacter[]>(
		readParsed(SAVED_CHARACTERS_KEY, parseSavedCharacters).characters
	);

	get list(): readonly SavedCharacter[] {
		return this.#list;
	}

	#set(next: SavedCharacter[]): void {
		this.#list = next;
		writeStored(SAVED_CHARACTERS_KEY, { version: SAVED_CHARACTERS_VERSION, characters: next });
	}

	get(savedId: string): SavedCharacter | undefined {
		return this.#list.find((c) => c.savedId === savedId);
	}

	/** Saves over `savedId`, or as a new character for `game`; returns the saved id. */
	save(fields: CharacterFields, savedId?: string, game?: string): string {
		const entry = characterEntry($state.snapshot(fields) as CharacterFields);
		const id = savedId && this.get(savedId) ? savedId : newSavedId();
		const saved: SavedCharacter = {
			savedId: id,
			entry,
			...(game && game !== DEFAULT_GAME ? { game } : {}),
			updatedAt: Date.now()
		};
		this.#set([saved, ...this.#list.filter((c) => c.savedId !== id)]);
		return id;
	}

	/** Shows the account's characters (library-items-sync.svelte.ts). */
	show(characters: SavedCharacter[]): void {
		this.#set(characters);
	}

	remove(savedId: string): void {
		this.#set(this.#list.filter((c) => c.savedId !== savedId));
	}
}

export const savedCharacters = new SavedCharacterList();
