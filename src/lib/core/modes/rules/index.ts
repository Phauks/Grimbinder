/**
 * The special rules the app ships, A to Z by name: each one is its file beside this, the very
 * file the Workshop holds (Trevor, 2026-12-23: special rules as Workshop items), with its
 * credits in `sources` and `authors` and its own switches in `switches`. Nothing else in the app
 * knows a rule by its id. Every wording in them is one Trevor approved (approved-about.ts).
 */
import type { SpecialRule } from '../types.ts';
import binarySupernovae from './binary-supernovae.json' with { type: 'json' };
import councilOfTheDead from './council-of-the-dead.json' with { type: 'json' };
import djinnsBargain from './djinns-bargain.json' with { type: 'json' };
import duplicateCharacters from './duplicate-characters.json' with { type: 'json' };
import iSeeDeadPeople from './i-see-dead-people.json' with { type: 'json' };
import infinitePossibilities from './infinite-possibilities.json' with { type: 'json' };
import oneDayMore from './one-day-more.json' with { type: 'json' };
import phantomDetectives from './phantom-detectives.json' with { type: 'json' };
import plusOne from './plus-one.json' with { type: 'json' };
import seat7 from './seat-7.json' with { type: 'json' };
import specters from './specters.json' with { type: 'json' };
import stowedAway from './stowed-away.json' with { type: 'json' };
import trainedKiller from './trained-killer.json' with { type: 'json' };
import warrens from './warrens.json' with { type: 'json' };

/** Checked as any rule file is by the unit tests (modes.test.ts), so not read again here. */
const shipped = (file: unknown) => file as SpecialRule;

export const SPECIAL_RULES: readonly SpecialRule[] = [
	plusOne,
	binarySupernovae,
	councilOfTheDead,
	duplicateCharacters,
	infinitePossibilities,
	iSeeDeadPeople,
	specters,
	stowedAway,
	seat7,
	djinnsBargain,
	oneDayMore,
	phantomDetectives,
	warrens,
	trainedKiller
].map(shipped);

export function specialRuleById(id: string): SpecialRule | undefined {
	return SPECIAL_RULES.find((r) => r.id === id);
}
