/**
 * What the Import box added besides a script saved to this device (Trevor, 2026-12-22: one
 * Import box for scripts, rules, modes and games), so the screen it was opened from can use it:
 * New game plays the game, picks the mode or turns on the rule; the Library opens the item.
 */
export type Imported =
	| { kind: 'game'; id: string }
	/** `id`: the mode's or rule's own id. `key`: its Library key. */
	| { kind: 'mode' | 'rule'; id: string; key: string }
	/** Characters, a collection, an art pack and the like: kept in the Library. */
	| { kind: 'item'; key: string };

/** What New game can use: also a saved script, as the script picker's choice value. */
export type ImportedForGame = Imported | { kind: 'script'; choice: string };
