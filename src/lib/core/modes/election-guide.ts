/**
 * How to write a whole game of elections (Trevor, 2026-12-22: "Election games first" of every
 * game in one format), for the format guide: every object of the file's `game`, drawn from the
 * specs its reader checks (`data/ruleset/election-parts.ts`), so a field added there appears
 * here with no further work.
 */
import starts from '#lib/core/data/ruleset/starts/election.json' with { type: 'json' };
import { ELECTION_PARTS } from '#lib/core/data/ruleset/election-parts.ts';
import { partObjects, type GuideObject } from './guide-objects.ts';
import { exampleFile } from './table-example.ts';

export const ELECTION_GUIDE_INTRO = [
	'A leader nominates, everyone votes at once, and the chosen players play secret cards. Nobody hosts it.',
	'Write your own as one JSON object with "kind": "game", the fields of The file, and a game with alignments, types, setup and election.',
	'Set policies for cards enacted from a deck, or quests for teams sent on quests, and never both.',
	'The app runs the whole game, so the file has no setup sections, rules, characters, scripts or info tokens.',
	'Import checks that a table can always finish: for example, that the deck can’t run out and that somebody can always be nominated.'
];

/** Every object of an election game, outermost first, in the order a file is written. */
export const ELECTION_GUIDE: GuideObject[] = partObjects(ELECTION_PARTS);

/** A whole file to start from: what the Game designer starts one as. */
export const ELECTION_EXAMPLE = exampleFile(starts.quests);
