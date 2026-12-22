/**
 * The day's limits on nominations and executions (step 5 of taking Blood on the Clocktower out of
 * the engine, Trevor 2026-12-18). Blood on the Clocktower's file sets them: only the living nominate,
 * each once a day, each player is nominated once a day, and there is one execution a day
 * (https://wiki.bloodontheclocktower.com/Glossary, "Nomination" and "Execution"). A game that
 * leaves a limit out has none. Breaking one is a warning, never a lock, and a character's ability
 * still changes it (the Butcher, the Golem).
 */
import { about, B, INT, obj, oneOf, opt } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

export const NOMINATIONS = gamePart(
	about(
		'Limits on the day’s nominations and executions. A limit left out is none.',
		obj({
			perDay: opt(about('Nominations each living player may make a day.', INT)),
			livingOnly: opt(about('Only the living may nominate.', B)),
			nominatedOnce: opt(about('Each player may be nominated only once a day.', B)),
			by: opt(
				about(
					'Who makes a nomination in a game on the players’ own devices: `players`, each from their own, or `host`, who records it for them (left out, `host`). The host may always record one.',
					oneOf(['host', 'players'])
				)
			),
			executionsPerDay: opt(about('Executions a day.', INT))
		})
	),
	{}
);
