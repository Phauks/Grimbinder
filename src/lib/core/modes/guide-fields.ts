/**
 * The pieces the game mode and special rule guides are written with (format-guide.ts): the
 * guide's own shapes, the fields every part has, and the format's revision.
 */
import type { GamePartKey } from '#lib/core/data/ruleset/parts/index.ts';
import type { ModeSection, RuleOnlySection } from './types.ts';

/**
 * The rolling revision of the format while it is developed (Trevor, 2026-10-18): it goes up
 * with every change to the format, however small. A file says which revision it was written
 * for in `revision`; from `KEPT_FROM_REVISION` on it is upgraded as it is read (kept-files.ts),
 * so raising this needs that file's step too.
 */
export const GAME_MODE_REVISION = 28;

/** The first revision whose files every later build reads (kept-files.ts, Trevor 2026-12-17). */
export const KEPT_FROM_REVISION = 22;

export interface GuideField {
	name: string;
	/** How the value is written, e.g. "text", "true or false", "list of character ids". */
	type: string;
	required: boolean;
	/** What it means, and what happens when it is left out. */
	about: string;
	/** The values it may take, when it is one of a few. */
	values?: readonly string[];
}

export interface GuideKind {
	kind: string;
	about: string;
	fields: GuideField[];
}

export interface GuideSection {
	/** A setup section, or a part of the game (`data/ruleset/parts/`). */
	part: ModeSection | RuleOnlySection | GamePartKey;
	/** One object, or a list of them. */
	list: boolean;
	about: string;
	/** Fields every kind of this part has (besides `cite` and `instructions`, which every part has). */
	fields: GuideField[];
	kinds: GuideKind[];
}

export const CITE: GuideField = {
	name: 'cite',
	type: 'https link',
	required: false,
	about: 'The page this part comes from, when it is not the mode’s first source.'
};

/** Required on a section the app doesn't run (validate.ts). */
export const INSTRUCTIONS: GuideField = {
	name: 'instructions',
	type: 'text',
	required: false,
	about:
		'What the Storyteller does for this part. Required on a part Inspect shows as run by the Storyteller, so the file alone says what the game needs.'
};

export const IDS = 'list of character ids';
export const SEATED = ['townsfolk', 'outsider', 'minion', 'demon'] as const;
export const TYPES = [...SEATED, 'traveller', 'fabled', 'loric'] as const;
