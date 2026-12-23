/**
 * How the app reads the night aloud when nobody hosts (Host: The app): the pauses in its lines
 * and the time players get to act (Trevor, 2026-12-17: "for designing games, we will need to be
 * able to design cadence of audio as well"; 2026-12-23, he picked usual pauses, each one
 * changeable on the night's lines themselves). A game that leaves it out is read as the samples
 * he heard were.
 */
import { about, COUNT, list, obj, opt, secondsOf, STR } from '#lib/core/data/field-spec.ts';
import { CADENCE } from '#lib/core/voice/narrator-voice.ts';
import { gamePart } from './part.ts';

/** The pauses offered, in seconds; a file may set any up to the longest. */
export const PAUSE_OFFERS = [0, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.5, 2, 2.5, 3, 4, 5];
const pause = secondsOf(5, PAUSE_OFFERS);
const act = secondsOf(120, [5, 10, 15, 20, 25, 30, 45, 60, 90, 120]);

export const NARRATOR = gamePart(
	about(
		'How the app reads the night aloud when it runs the game: how long it pauses, in seconds, and how long players get to act.',
		obj({
			comma: about('The pause after a comma.', pause),
			colon: about('The pause after a colon or semicolon.', pause),
			sentence: about('The pause after a sentence, inside a line.', pause),
			line: about('The pause at the end of a line.', pause),
			act: about('The time a character’s players get to act before it is sent back to sleep.', act),
			pauses: opt(
				about(
					'Single pauses that differ from the usual ones. A line that is worded differently later goes back to the usual pauses.',
					list(
						obj({
							line: about('The whole line, as it is read.', STR),
							phrase: about('Which of its phrases the pause follows; 1 is the first.', COUNT),
							seconds: about('How long it is.', pause)
						})
					)
				)
			)
		})
	),
	CADENCE
);
