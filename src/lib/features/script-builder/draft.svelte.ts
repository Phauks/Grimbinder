import type { MadeFonts } from '#lib/core/data/fonts.ts';
import type { CharacterId } from '#lib/core/data/types.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';
import type { HomebrewEntry } from '#lib/core/rules/setup/script-builder.ts';
import type { VariationOf } from '#lib/features/scripts/saved-scripts.ts';
import { DEFAULT_GAME } from '#lib/core/data/game-characters.ts';
import { emptyDraft, parseDraft, type DraftCredit, type ScriptDraft } from './draft.ts';

const STORAGE_KEY = 'grim-games:script-builder';

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
	return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
}

/** The script on the builder, saved on this device on every change. */
class ScriptBuilderDraft {
	// Blocked storage or damaged JSON starts empty; the builder still works this visit.
	#draft = $state<ScriptDraft>(readParsed(STORAGE_KEY, parseDraft));

	get current(): ScriptDraft {
		return this.#draft;
	}

	#set(next: ScriptDraft): void {
		this.#draft = next;
		// No storage: the draft lasts this visit only.
		writeStored(STORAGE_KEY, next);
	}

	/**
	 * Builds for another game: an empty script of that game, as its characters, types and
	 * counts are its own. The name, author and the rest of the details stay.
	 */
	setGame(game: string): void {
		const { name, author, scriptVersion, description, fonts, rulesText, rulesBlock } = this.#draft;
		const next: ScriptDraft = {
			...emptyDraft(game === DEFAULT_GAME ? undefined : game),
			name,
			author
		};
		if (scriptVersion) next.scriptVersion = scriptVersion;
		if (description) next.description = description;
		if (fonts) next.fonts = fonts;
		// The script's own words stay; special rules are written for a game, so they go.
		if (rulesText) next.rulesText = rulesText;
		if (rulesBlock) next.rulesBlock = rulesBlock;
		this.#set(next);
	}

	setName(name: string): void {
		this.#set({ ...this.#draft, name });
	}

	setAuthor(author: string): void {
		this.#set({ ...this.#draft, author });
	}

	setScriptVersion(scriptVersion: string): void {
		this.#set({ ...this.#draft, scriptVersion });
	}

	setDescription(description: string): void {
		this.#set({ ...this.#draft, description });
	}

	/** The script's fonts; none left means the reader's own. */
	setFonts(fonts: MadeFonts): void {
		const next: ScriptDraft = { ...this.#draft, fonts };
		if (!Object.keys(fonts).length) delete next.fonts;
		this.#set(next);
	}

	/** The script's own rules, one per line. */
	setRulesText(rulesText: string): void {
		this.#set({ ...this.#draft, rulesText });
	}

	/** The special rule files the script brings. */
	setSpecialRules(specialRules: NonNullable<ScriptDraft['specialRules']>): void {
		this.#set({ ...this.#draft, specialRules });
	}

	/** The game mode the script is made for; `undefined` is Standard. */
	setMode(mode: string | undefined): void {
		const next: ScriptDraft = { ...this.#draft };
		if (mode) next.mode = mode;
		else delete next.mode;
		// A new mode brings its own usual counts.
		delete next.expected;
		this.#set(next);
	}

	/** Sets how many of a type the script should have; `undefined` goes back to the usual count. */
	setExpected(type: string, count: number | undefined): void {
		const expected = { ...this.#draft.expected };
		if (count === undefined) delete expected[type];
		else expected[type] = count;
		const next: ScriptDraft = { ...this.#draft, expected };
		if (!Object.keys(expected).length) delete next.expected;
		this.#set(next);
	}

	/** Every type back to the size's usual count. */
	resetExpected(): void {
		const next: ScriptDraft = { ...this.#draft };
		delete next.expected;
		this.#set(next);
	}

	/**
	 * Adds the character, or takes it off when it is already on. A homebrew character comes
	 * with its definition (and credit, when known), kept while it is on the script.
	 */
	toggle(id: CharacterId, homebrew?: { entry: HomebrewEntry; credit?: DraftCredit }): void {
		const { ids, homebrew: entries, credits } = this.#draft;
		if (ids.includes(id)) {
			this.#set({
				...this.#draft,
				ids: ids.filter((x) => x !== id),
				homebrew: without(entries, id),
				credits: without(credits, id)
			});
			return;
		}
		this.#set({
			...this.#draft,
			ids: [...ids, id],
			homebrew: homebrew ? { ...entries, [id]: homebrew.entry } : entries,
			credits: homebrew?.credit ? { ...credits, [id]: homebrew.credit } : credits
		});
	}

	/**
	 * A homebrew character on the script was edited (its id may have changed with its name):
	 * the new definition takes its place, in the same spot on the script.
	 */
	replaceHomebrew(oldId: CharacterId, id: CharacterId, entry: HomebrewEntry): void {
		const { ids, homebrew, credits } = this.#draft;
		if (!ids.includes(oldId)) return;
		const kept = ids.filter((x) => x !== id || x === oldId);
		this.#set({
			...this.#draft,
			ids: kept.map((x) => (x === oldId ? id : x)),
			homebrew: { ...without(homebrew, oldId), [id]: entry },
			credits: oldId === id ? credits : without(credits, oldId)
		});
	}

	/** After saving: later saves replace that saved script, which is a variation of `variationOf`. */
	setEditing(scriptId: string | undefined, variationOf?: VariationOf): void {
		const next: ScriptDraft = { ...this.#draft, editing: scriptId, variationOf };
		if (!scriptId) delete next.editing;
		if (!variationOf) delete next.variationOf;
		this.#set(next);
	}

	replace(draft: ScriptDraft): void {
		this.#set(draft);
	}

	/** An empty script, for the game the last one was built for. */
	clear(): void {
		this.#set(emptyDraft(this.#draft.game));
	}
}

export const scriptBuilderDraft = new ScriptBuilderDraft();
