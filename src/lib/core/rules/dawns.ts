/**
 * Which "New day" began each day of a game, read from its log. A game can go back to an earlier
 * day or night with the board kept as it is (`GoToDay`), so the days begun are those still
 * standing, not every New day in the log. Pure: takes the events as they are applied.
 */

/** What this reads of an event (engine/events.ts): a day begun, or the days gone back to. */
interface DayEvent {
	type: string;
	days?: number;
}

/** The days begun after `event`, given those begun before it. */
export function daysAfter(days: number, event: DayEvent): number {
	if (event.type === 'DayStarted') return days + 1;
	return event.type === 'DayReopened' ? (event.days ?? days) : days;
}

/**
 * Where each day now standing began: for Day 1, 2, 3 in turn, the place in `steps` of the one
 * that holds its New day. The last is the most recent dawn.
 */
export function dawnPlaces(steps: readonly (readonly DayEvent[])[]): number[] {
	const out: number[] = [];
	steps.forEach((events, place) => {
		for (const event of events) {
			if (event.type === 'DayStarted') out.push(place);
			else if (event.type === 'DayReopened') out.length = daysAfter(out.length, event);
		}
	});
	return out;
}

/** The events since the most recent dawn, or all of them before the first. */
export function sinceDawn<E extends DayEvent>(events: readonly E[]): readonly E[] {
	return events.slice((dawnPlaces(events.map((e) => [e])).at(-1) ?? -1) + 1);
}
