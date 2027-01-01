/**
 * What came of a secret choice once everyone has chosen: the rules in its game's file decide
 * (data/ruleset/parts/secretChoices.ts), and the Storyteller may set another winner.
 */
import type { Chooser, Picks, SecretChoiceRule } from './types.ts';

export interface SecretOutcome {
	/** Who won; none after a draw, where what was chosen wins (`most`) or where nobody does. */
	winners: Chooser[];
	/** What won, when one choice did: what beat the rest, the number, or what most chose. */
	won?: string;
	/** What it beat, when that is one thing. */
	beat?: string;
	draw?: true;
	/** The Storyteller set the winner: nothing that was chosen is shown. */
	byHand?: true;
}

const DRAW: SecretOutcome = { winners: [], draw: true };

export function secretOutcome(rule: SecretChoiceRule, picks: Picks): SecretOutcome {
	const chosen = Object.entries(picks) as [Chooser, string][];
	const who = (pick: string) => chosen.filter(([, p]) => p === pick).map(([chooser]) => chooser);
	const values = [...new Set(chosen.map(([, pick]) => pick))];
	switch (rule.wins) {
		case 'nobody':
			return { winners: [] };
		case 'beats':
			return beaten(rule, values, who);
		case 'highest':
		case 'lowest': {
			const numbers = values.map(Number);
			const won = String(rule.wins === 'highest' ? Math.max(...numbers) : Math.min(...numbers));
			const winners = who(won);
			return winners.length === 1 ? { winners, won } : DRAW;
		}
		case 'alone': {
			const winners = values.flatMap((value) => (who(value).length === 1 ? who(value) : []));
			return winners.length ? { winners } : DRAW;
		}
		case 'most': {
			const most = Math.max(...values.map((value) => who(value).length));
			const top = values.filter((value) => who(value).length === most);
			return top.length === 1 ? { winners: [], won: top[0] } : DRAW;
		}
	}
}

/** Whoever chose what beats something chosen and is beaten by nothing chosen. */
function beaten(
	rule: SecretChoiceRule,
	values: readonly string[],
	who: (pick: string) => Chooser[]
): SecretOutcome {
	const beats = (a: string, b: string) =>
		!!rule.options?.find((o) => o.id === a)?.beats?.includes(b);
	const won = values.filter(
		(value) => values.some((v) => beats(value, v)) && !values.some((v) => beats(v, value))
	);
	if (won.length !== 1) {
		const winners = won.flatMap(who);
		return winners.length ? { winners } : DRAW;
	}
	const lost = values.filter((v) => beats(won[0], v));
	return { winners: who(won[0]), won: won[0], ...(lost.length === 1 ? { beat: lost[0] } : {}) };
}

/** Whether `pick` is one this choice offers, in a game with these seats. */
export function isPick(rule: SecretChoiceRule, pick: unknown, seats: readonly string[]): boolean {
	if (typeof pick !== 'string') return false;
	if (rule.from === 'list') return !!rule.options?.some((o) => o.id === pick);
	if (rule.from === 'player') return seats.includes(pick);
	return /^\d{1,2}$/.test(pick) && String(Number(pick)) === pick && Number(pick) <= rule.most!;
}
