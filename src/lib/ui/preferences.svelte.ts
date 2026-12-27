import { readParsed, writeStored } from '#lib/ui/stored.ts';
import { themeById } from '#lib/ui/themes/library-themes.svelte.ts';
import {
	DEFAULT_PREFERENCES,
	parsePreferences,
	preferencesFor,
	resolveStyles,
	withChange,
	withGameReset,
	type Preferences
} from '#lib/ui/preferences.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';

const STORAGE_KEY = 'grim-games:preferences:v1';

function read(): Preferences {
	// Private mode, blocked storage or corrupt JSON read as nothing: the defaults.
	return readParsed(STORAGE_KEY, parsePreferences);
}

function write(prefs: Preferences): void {
	// Storage full or blocked: the choice still applies for this visit.
	writeStored(STORAGE_KEY, prefs);
}

/**
 * The device's preferences, persisted in localStorage on every change. Each game keeps its own
 * settings (Trevor, 2026-12-18: a Settings tab per game): `current` is them as the game on
 * screen sees them, and a change to one of them goes to that game alone.
 */
class PreferencesStore {
	#stored = $state<Preferences>(read());
	/** The game on screen, by its id (`useGameWords`); the main game elsewhere. */
	game = $state(MAIN_GAME.id);
	current = $derived(preferencesFor(this.#stored, this.game));
	theme = $derived(themeById(this.current.themeId));
	/** The button, tab and heading styles on screen. */
	styles = $derived(resolveStyles(this.current, this.theme));

	/** Everything saved, each game's own settings apart: what the account keeps. */
	get stored(): Preferences {
		return this.#stored;
	}

	/** Lays saved preferences over these whole, each game's own included (account sync). */
	replace(change: Partial<Preferences>): void {
		this.#stored = parsePreferences({ ...this.#stored, ...change });
		write(this.#stored);
	}

	/** The preferences as `game` sees them, for its own Settings tab. */
	forGame(game: string): Preferences {
		return preferencesFor(this.#stored, game);
	}

	update(change: Partial<Preferences>): void {
		this.updateGame(this.game, change);
	}

	/** A change from `game`'s Settings tab: its own settings go to it alone. */
	updateGame(game: string, change: Partial<Preferences>): void {
		this.#stored = withChange(this.#stored, game, change);
		write(this.#stored);
	}

	/** `game`'s own settings back to their defaults. */
	resetGame(game: string): void {
		this.#stored = withGameReset(this.#stored, game);
		write(this.#stored);
	}

	reset(): void {
		this.#stored = { ...DEFAULT_PREFERENCES };
		write(this.#stored);
	}
}

export const preferences = new PreferencesStore();
