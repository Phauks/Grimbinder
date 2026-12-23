/**
 * The table games that left the app for the Workshop, as the rules their files play by, for the
 * tests of the engines that run them: real games of each shape, under their plain ids.
 */
import { readElection, type ElectionRules } from '#lib/core/data/ruleset/read-election.ts';
import { readWord, type WordRules } from '#lib/core/data/ruleset/read-word.ts';
import { wordRules as bundledWordRules } from '#lib/core/word-games/rules.ts';
import crookedCouncil from './crooked-council.game.json' with { type: 'json' };
import dryCounty from './dry-county.game.json' with { type: 'json' };
import imposter from './imposter.game.json' with { type: 'json' };

/** A game's file as its engine reads it, its parts beside its name. */
const flat = <G extends object>(file: { name: string; version: number; game: G }, id: string) => ({
	id,
	name: file.name,
	version: file.version,
	...file.game
});

export const CROOKED_COUNCIL = flat(crookedCouncil, 'crooked-council');
export const DRY_COUNTY = flat(dryCounty, 'dry-county');
export const IMPOSTER = flat(imposter, 'imposter');

function rulesOf<R>(read: { ok: true; rules: R } | { ok: false; issues: readonly string[] }): R {
	if (!read.ok) throw new Error(read.issues.join('\n'));
	return read.rules;
}

const ELECTIONS = { 'crooked-council': CROOKED_COUNCIL, 'dry-county': DRY_COUNTY };

export const electionRules = (id: keyof typeof ELECTIONS): ElectionRules =>
	rulesOf(readElection(ELECTIONS[id]));

/** A secret word game's rules, whether it is one of these or still in the app. */
export const wordRules = (id: string): WordRules =>
	id === 'imposter' ? rulesOf(readWord(IMPOSTER)) : bundledWordRules(id);
