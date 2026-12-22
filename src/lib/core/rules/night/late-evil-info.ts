/**
 * The Minion info and Demon info steps on a night after the first. A character whose
 * `evilInfo.wakeToken` reminder is on a player tonight brings both steps back, right after
 * its own step (the Poppy Grower's Evil Wakes: once it dies, the Minions and Demon learn each
 * other that night, https://wiki.bloodontheclocktower.com/Poppy_Grower).
 */
import { inTypeWords } from '#lib/core/data/ruleset/type-text.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import type { Game } from '#lib/core/model/types.ts';
import { isNightMarker, type NightStep } from './night-order.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { teamInfoSteps, teamInfoWords, type TeamInfoStep } from './team-info.ts';
import { type Night } from '#lib/core/model/overrides.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';

/** The character whose wake token is on a player, if any. */
function wokenBy(game: Game, characters: CharacterLookup): string | undefined {
	for (const seatId of game.seating) {
		for (const r of game.seats[seatId].reminders) {
			const token = rulesFor(game, r.characterId, characters)?.evilInfo?.wakeToken;
			if (token !== undefined && token === r.label) return r.characterId;
		}
	}
	return undefined;
}

export function withLateEvilInfoSteps<T extends NightStep>(
	steps: readonly T[],
	game: Game,
	characters: CharacterLookup,
	night: Night
): (T | NightStep)[] {
	if (night === 'first') return [...steps];
	const ruleset = rulesetOf(game.script);
	const team = teamInfoSteps(ruleset);
	if (team.length === 0 || steps.some((s) => team.some((t) => t.id === s.id))) return [...steps];
	const by = wokenBy(game, characters);
	if (!by) return [...steps];
	const name = characters.get(by)?.name ?? by;
	const why = `${name}: its reminder is on, so the ${teamInfoWords(team)} steps happen tonight.`;
	const marker = (step: TeamInfoStep): NightStep => ({
		id: step.id,
		kind: 'marker',
		title: step.name,
		team: step.alignment,
		reminder: step.other,
		afterDawn: false,
		placement: 'marker',
		notes: [
			isNightMarker(step.id)
				? inTypeWords(
						`${name}: its reminder is on, so the {minion_many} and {demon_one} learn each other tonight.`,
						ruleset
					)
				: why
		]
	});
	const own = steps.findIndex((s) => s.id === by);
	// Right after its own step, or after Dusk when it has none tonight.
	const at = own >= 0 ? own + 1 : Math.max(steps.findIndex((s) => s.id === 'dusk') + 1, 0);
	return [...steps.slice(0, at), ...team.map(marker), ...steps.slice(at)];
}
