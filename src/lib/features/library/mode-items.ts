/**
 * The games, game modes and special rules added on this device, as Library items (Trevor,
 * 2026-11-01: mode files in the Library beside scripts, characters and collections; games
 * 2026-12-22). They stay in their own stores, which New game and Special rules read; the
 * Library lists them with folders and tags kept under `game:<id>`, `mode:<id>` and `rule:<id>`.
 */
import type { AnyGameFile, GameMode, SpecialRule } from '#lib/core/modes/index.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { customModes } from '#lib/features/modes/custom-modes.svelte.ts';
import { customRules } from '#lib/features/modes/custom-rules.svelte.ts';
import { modeFileText } from '#lib/features/modes/mode-share.ts';
import { shownAbout } from '#lib/features/modes/own-wording.svelte.ts';
import { gameKey, modeKey, ruleKey, type LibraryItem } from './library-items.ts';

/** What the Game designer makes: a game, a game mode or a special rule. */
export type DesignerFile = AnyGameFile | GameMode | SpecialRule;
type DesignerKind = 'game' | 'mode' | 'rule';

const KEYS: Record<DesignerKind, (id: string) => string> = {
	game: gameKey,
	mode: modeKey,
	rule: ruleKey
};

/** The Library kind of a file: a mode's own `kind` may be left out. */
export const kindOf = (file: DesignerFile): DesignerKind =>
	file.kind === 'game' ? 'game' : file.kind === 'special-rule' ? 'rule' : 'mode';

export const designerKey = (file: DesignerFile): string => KEYS[kindOf(file)](file.id);

export interface ModeItem extends LibraryItem {
	kind: DesignerKind;
	/** One muted line under the name: its first author, as the file names them. */
	sub: string;
	mode: DesignerFile;
}

function item(mode: DesignerFile): ModeItem {
	const aliases = 'aliases' in mode ? (mode.aliases ?? []) : [];
	return {
		key: designerKey(mode),
		kind: kindOf(mode),
		name: mode.name,
		haystack: foldForSearch(
			[mode.name, ...aliases, (mode.kind === 'game' ? mode.about : shownAbout(mode)) ?? ''].join(
				' '
			)
		),
		sub: mode.authors?.[0]?.title ?? '',
		mode
	};
}

/** Every game, then every mode, then every rule, added on this device. */
export function modeItems(): ModeItem[] {
	return [...customGames.all, ...customModes.list, ...customRules.list].map(item);
}

/** The game, mode or rule behind a Library key, while it is still on this device. */
export function modeAt(key: string | undefined): DesignerFile | undefined {
	return key ? modeItems().find((i) => i.key === key)?.mode : undefined;
}

/** The file Download saves: the mode file as Share and the Game designer write it. */
export const modeJson = (mode: DesignerFile): unknown => JSON.parse(modeFileText(mode));
