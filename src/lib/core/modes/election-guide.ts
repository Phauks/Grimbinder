/**
 * How to write a whole game of elections (Trevor, 2026-12-22: "Election games first" of every
 * game in one format), for the format guide: every object of the file's `game`, drawn from the
 * specs its reader checks (`data/ruleset/election-parts.ts`), so a field added there appears
 * here with no further work.
 */
import avalon from '#lib/core/data/ruleset/avalon.json' with { type: 'json' };
import type { FieldSpec, Variant } from '#lib/core/data/field-spec.ts';
import { ELECTION_PARTS } from '#lib/core/data/ruleset/election-parts.ts';
import { GAME_MODE_REVISION, type GuideField } from './guide-fields.ts';
import { specFields } from './setup-guide.ts';
import { GAME_MODE_FORMAT } from './types.ts';

/** One object of the file: where it sits (`game.election.words`), and its fields. */
export interface GuideObject {
	path: string;
	/** Whether the file holds a list of them there. */
	list: boolean;
	about: string;
	fields: GuideField[];
}

export const ELECTION_GUIDE_INTRO = [
	'Secret Hitler and Avalon are games of elections: a leader nominates, everyone votes at once, and the chosen players play secret cards. The app deals the roles and runs the game, so nobody hosts it.',
	'Write your own as one JSON object with "kind": "game", the fields of The file, and a game with the four parts below: alignments, types, setup and election. The election part is what makes it a game of elections.',
	'Set policies for cards enacted from a deck, as in Secret Hitler, or quests for teams sent on quests, as in Avalon, and never both.',
	'The app runs the whole game, so the file has no setup sections, rules, characters, scripts or info tokens of its own.',
	'Import checks that a table can always finish: for example, that the deck can’t run out and that somebody can always be nominated.'
];

/** The settings that tell one shape of a value from the others, for the guide's path to it. */
const shapeName = (v: Variant) => v.tag ?? v.label;

/**
 * The object `spec` holds, itself or as each entry of a list, and every one inside it. A value of
 * several shapes gives one object for each, named after its path (`setup (table)`).
 */
export function specObjects(path: string, spec: FieldSpec, said = spec.about): GuideObject[] {
	if (spec.kind === 'byKey') return specObjects(`${path}.<name>`, spec.of, said);
	const item = spec.kind === 'list' ? spec.of : spec;
	const about = said ?? item.about ?? '';
	if (item.kind === 'variants')
		return item.variants.flatMap((v) =>
			specObjects(`${path} (${shapeName(v)})`, v.spec, v.spec.about ?? about).map((o, i) =>
				i === 0 ? { ...o, list: spec.kind === 'list' } : o
			)
		);
	if (item.kind !== 'object') return [];
	return [
		{ path, list: spec.kind === 'list', about, fields: specFields(item) },
		...item.fields.flatMap((f) => specObjects(`${path}.${f.key}`, f.spec))
	];
}

/** Every object of an election game, outermost first, in the order a file is written. */
export const ELECTION_GUIDE: GuideObject[] = Object.entries(ELECTION_PARTS).flatMap(
	([part, { spec }]) => specObjects(`game.${part}`, spec)
);

const { alignments, types, setup, election, source } = avalon;

/** A whole file to start from: Avalon's own parts. */
export const ELECTION_EXAMPLE = {
	kind: 'game',
	format: GAME_MODE_FORMAT,
	revision: GAME_MODE_REVISION,
	id: 'my-avalon',
	name: 'My Avalon',
	version: 1,
	sources: [{ title: 'Avalon’s rules', url: source }],
	game: { alignments, types, setup, election }
};
