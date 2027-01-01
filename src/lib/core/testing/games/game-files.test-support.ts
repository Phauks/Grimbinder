/**
 * The table games that are Workshop files, as the rules their files play by, for the tests of the
 * engines that run them: real games of each shape, under their plain ids.
 */
import { readAsk, type AskRules } from '#lib/core/data/ruleset/read-ask.ts';
import { readBluff, type BluffRules } from '#lib/core/data/ruleset/read-bluff.ts';
import { readElection, type ElectionRules } from '#lib/core/data/ruleset/read-election.ts';
import { readNight, type NightRules } from '#lib/core/data/ruleset/read-night.ts';
import { readPlace, type PlaceRules } from '#lib/core/data/ruleset/read-place.ts';
import { readQuick, type QuickRules } from '#lib/core/data/ruleset/read-quick.ts';
import { readRooms, type RoomsRules } from '#lib/core/data/ruleset/read-rooms.ts';
import { readTrick, type TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
import { readWord, type WordRules } from '#lib/core/data/ruleset/read-word.ts';
import beforeSunup from './before-sunup.game.json' with { type: 'json' };
import crookedCouncil from './crooked-council.game.json' with { type: 'json' };
import crossedWires from './crossed-wires.game.json' with { type: 'json' };
import dryCounty from './dry-county.game.json' with { type: 'json' };
import foolsGold from './fools-gold.game.json' with { type: 'json' };
import hearts from './hearts.game.json' with { type: 'json' };
import imposter from './imposter.game.json' with { type: 'json' };
import leadingQuestion from './leading-question.game.json' with { type: 'json' };
import moonword from './moonword.game.json' with { type: 'json' };
import outOfPlace from './out-of-place.game.json' with { type: 'json' };
import pieThief from './pie-thief.game.json' with { type: 'json' };
import sketchyCharacter from './sketchy-character.game.json' with { type: 'json' };
import twoCabins from './two-cabins.game.json' with { type: 'json' };
import underYourHat from './under-your-hat.game.json' with { type: 'json' };

/** A game's file as its engine reads it, its parts beside its name. */
const flat = <G extends object>(file: { name: string; version: number; game: G }, id: string) => ({
	id,
	name: file.name,
	version: file.version,
	source: '',
	...file.game
});

export const BEFORE_SUNUP = flat(beforeSunup, 'before-sunup');
export const CROOKED_COUNCIL = flat(crookedCouncil, 'crooked-council');
export const CROSSED_WIRES = flat(crossedWires, 'crossed-wires');
export const DRY_COUNTY = flat(dryCounty, 'dry-county');
export const FOOLS_GOLD = flat(foolsGold, 'fools-gold');
export const HEARTS = flat(hearts, 'hearts');
export const IMPOSTER = flat(imposter, 'imposter');
export const LEADING_QUESTION = flat(leadingQuestion, 'leading-question');
export const MOONWORD = flat(moonword, 'moonword');
export const OUT_OF_PLACE = flat(outOfPlace, 'out-of-place');
export const PIE_THIEF = flat(pieThief, 'pie-thief');
export const SKETCHY_CHARACTER = flat(sketchyCharacter, 'sketchy-character');
export const TWO_CABINS = flat(twoCabins, 'two-cabins');
export const UNDER_YOUR_HAT = flat(underYourHat, 'under-your-hat');

function rulesOf<R>(read: { ok: true; rules: R } | { ok: false; issues: readonly string[] }): R {
	if (!read.ok) throw new Error(read.issues.join('\n'));
	return read.rules;
}

const ELECTIONS = { 'crooked-council': CROOKED_COUNCIL, 'dry-county': DRY_COUNTY };

export const electionRules = (id: keyof typeof ELECTIONS): ElectionRules =>
	rulesOf(readElection(ELECTIONS[id]));

const NIGHTS = { 'before-sunup': BEFORE_SUNUP, 'pie-thief': PIE_THIEF };

export const nightRules = (id: keyof typeof NIGHTS): NightRules => rulesOf(readNight(NIGHTS[id]));

const WORDS = {
	imposter: IMPOSTER,
	'crossed-wires': CROSSED_WIRES,
	'sketchy-character': SKETCHY_CHARACTER
};

export const wordRules = (id: keyof typeof WORDS): WordRules => rulesOf(readWord(WORDS[id]));

const QUESTIONS = { 'leading-question': LEADING_QUESTION, moonword: MOONWORD };

export const askRules = (id: keyof typeof QUESTIONS): AskRules => rulesOf(readAsk(QUESTIONS[id]));

/** The rules of the one game here of each of these kinds. */
export const goldRules = (): BluffRules => rulesOf(readBluff(FOOLS_GOLD));
export const placeRules = (): PlaceRules => rulesOf(readPlace(OUT_OF_PLACE));
export const quickRules = (): QuickRules => rulesOf(readQuick(UNDER_YOUR_HAT));
export const roomsRules = (): RoomsRules => rulesOf(readRooms(TWO_CABINS));
export const heartsRules = (): TrickRules => rulesOf(readTrick(HEARTS));
