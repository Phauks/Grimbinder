/**
 * How an achievement is earned, in words the app writes from its check (Trevor, 2026-12-18), so
 * a set can never say one thing and check another. Every word comes from the set's own game:
 * its characters, its types and teams, what it calls the host and a day.
 */
import type { Check, GameFacts } from '#lib/core/achievements/index.ts';
import type { Character } from '#lib/core/data/index.ts';
import { dayName } from '#lib/core/data/ruleset/round-names.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { endReasonCharacter, type EndReason } from '#lib/core/rules/game-end/end-reason.ts';
import { endReasonLabel } from '#lib/features/game/end-reason-label.ts';
import { heldRuleset } from '#lib/features/modes/game-names.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** What the words need: the set's game, and its characters by id when they are loaded. */
export interface CheckWords {
	game: string;
	characters: ReadonlyMap<string, Pick<Character, 'name'>>;
}

const characterName = (words: CheckWords, id: string) => words.characters.get(id)?.name ?? id;

function ruleset(words: CheckWords): Ruleset | undefined {
	return heldRuleset(words.game);
}

function typeName(words: CheckWords, id: string): string {
	return ruleset(words)?.types.find((type) => type.id === id)?.one ?? id;
}

function teamName(words: CheckWords, id: string): string {
	return ruleset(words)?.alignments.find((team) => team.id === id)?.name ?? id;
}

/** Each fact as a phrase, in the order a reader would say them. */
function factPhrases(facts: GameFacts, words: CheckWords): string[] {
	const phrases: string[] = [];
	if (facts.minPlayers !== undefined) {
		phrases.push(t('achievements.fact.minPlayers', { count: facts.minPlayers }));
	}
	if (facts.characterInPlay !== undefined) {
		const character = characterName(words, facts.characterInPlay);
		phrases.push(t('achievements.fact.characterInPlay', { character }));
	}
	if (facts.ruleCharacter !== undefined) {
		const character = characterName(words, facts.ruleCharacter);
		phrases.push(t('achievements.fact.ruleCharacter', { character }));
	}
	if (facts.finalThree) phrases.push(t('achievements.fact.finalThree'));
	if (facts.minDays !== undefined) {
		const rules = ruleset(words);
		const day = rules ? dayName(rules, facts.minDays) : String(facts.minDays);
		phrases.push(t('achievements.fact.minDays', { day }));
	}
	if (facts.endReason !== undefined) {
		const by = endReasonCharacter(facts.endReason as EndReason);
		phrases.push(
			by
				? t('achievements.fact.endCharacter', { character: characterName(words, by) })
				: t('achievements.fact.endReason', {
						reason: endReasonLabel(facts.endReason as EndReason, new Map()) ?? facts.endReason
					})
		);
	}
	return phrases;
}

function joined(phrases: string[]): string {
	if (phrases.length <= 1) return phrases[0] ?? '';
	return t('achievements.fact.and', {
		first: phrases.slice(0, -1).join(', '),
		rest: phrases[phrases.length - 1]
	});
}

/** How the achievement with this check is earned: "Win a game while you are a Demon". */
export function howEarned(check: Check, words: CheckWords): string {
	switch (check.kind) {
		case 'playedAs':
			return t('achievements.how.playedAs', { character: characterName(words, check.character) });
		case 'playedType': {
			const type = typeName(words, check.type);
			return check.won
				? t('achievements.how.playedTypeWon', { type })
				: t('achievements.how.playedType', { type });
		}
		case 'playedTeam': {
			const team = teamName(words, check.team);
			return check.won
				? t('achievements.how.playedTeamWon', { team })
				: t('achievements.how.playedTeam', { team });
		}
		case 'changed':
			return check.what === 'alignment'
				? t('achievements.how.changedAlignment')
				: t('achievements.how.changedCharacter', {
						role: (ruleset(words)?.terms.role ?? 'character').toLocaleLowerCase()
					});
		case 'inGame':
			return t('achievements.how.inGame', { facts: joined(factPhrases(check.where, words)) });
		case 'gamesPlayed': {
			const facts = check.where ? joined(factPhrases(check.where, words)) : '';
			const count = check.count;
			if (check.as === 'storyteller') {
				const host = ruleset(words)?.terms.host ?? 'Storyteller';
				return facts
					? t('achievements.how.gamesHostedWhere', { count, host, facts })
					: t('achievements.how.gamesHosted', { count, host });
			}
			return facts
				? t('achievements.how.gamesPlayedWhere', { count, facts })
				: t('achievements.how.gamesPlayed', { count });
		}
	}
}
