/**
 * How the board names and draws a night step (its name, its icon) and the walk-through's own
 * keys and wording. The night order itself, and who wakes for each step, are pure rules in
 * `core/rules/night/board-steps.ts`.
 */
import { alignmentLabel } from '#lib/features/reference/game-words.svelte.ts';
import type { Alignment } from '#lib/core/data/types.ts';
import type { GameData } from '#lib/core/data/index.ts';
import type { CharacterLookup, Game, SeatId } from '#lib/core/model/index.ts';
import { diedSinceNewDay, revivedSinceNewDay } from '#lib/core/rules/night/night-numbers.ts';
import { MARKER_TEXT, isNightMarker, type NightStep } from '#lib/core/rules/night/night-order.ts';
import { SETUP_ALIGNMENT_STEP } from '#lib/core/rules/setup/setup-alignment.ts';
import {
	TRAVELLER_ALIGNMENT_STEP,
	TRAVELLER_JOINS_STEP
} from '#lib/core/rules/setup/traveller-alignment.ts';
import { type AnswerValue, type Reliability } from '#lib/core/rules/night/info/reliability.ts';
import type { CharacterId } from '#lib/core/data/index.ts';
import { type Night } from '#lib/core/model/overrides.ts';
import { boardNightSteps, tonight } from '#lib/core/rules/night/board-steps.ts';
import type { ScriptNightState } from '#lib/core/rules/night/script-night.ts';
import { sheetStepId } from '#lib/core/rules/night/copy-steps.ts';
import type { GameLog } from '#lib/core/engine/index.ts';
import type { SpecialRule } from '#lib/core/modes/index.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import { appliedEntries } from '#lib/core/engine/applied-entries.ts';
import type { StepCard } from '#lib/core/rules/night/info-token-characters.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** What a step's name needs: a player's night order passes its markers and characters too. */
export type NamedStep = Pick<
	NightStep,
	'id' | 'kind' | 'character' | 'title' | 'again' | 'pretend' | 'team'
>;

export function stepName(step: NamedStep): string {
	// A team info step carries its name in the game's words (team-info.ts).
	if (step.kind === 'marker')
		return step.title ?? (isNightMarker(step.id) ? MARKER_TEXT[step.id].name : step.id);
	// A second wake for a player who acts twice (`withActsTwiceSteps`) says "again".
	const again = step.again ? ' again' : '';
	// A step the pretend evil team acts out says so (Trevor, 2026-11-02: "Fake").
	const fake = step.pretend ? 'Fake ' : '';
	// eslint-disable-next-line grim/names-as-badges -- the step's own name, on its band (StepPiece)
	return `${fake}${step.title ?? step.character?.name ?? step.id}${again}`;
}

/** Steps with no character get an icon of their own. */
export const MARKER_ICONS: Record<string, IconSlot> = {
	dusk: 'night',
	dawn: 'day',
	minioninfo: 'players',
	demoninfo: 'demon',
	[TRAVELLER_ALIGNMENT_STEP]: 'traveller',
	[SETUP_ALIGNMENT_STEP]: 'alignment',
	[TRAVELLER_JOINS_STEP]: 'alive'
};

/** Seats revived since the New day, from the log: a first-night-only one wakes again tonight. */
export function revivedToday(log: GameLog): SeatId[] {
	return [...revivedSinceNewDay(appliedEntries(log).flatMap((e) => e.events))];
}

/**
 * What `stepWakes` needs from the log for tonight: who died, whose character changed and
 * who was revived since the New day, and, when anyone was revived, tonight's step ids (`order`).
 */
export function tonightFromLog(
	log: GameLog,
	game: Game,
	characters: CharacterLookup,
	data: GameData | undefined,
	today: Parameters<typeof boardNightSteps>[4],
	rules: readonly SpecialRule[]
): { diedTonight: Set<SeatId>; became: Set<SeatId>; revived: Set<SeatId>; order?: string[] } {
	const events = appliedEntries(log).flatMap((e) => e.events);
	const revived = revivedSinceNewDay(events);
	const order =
		data && revived.size > 0
			? boardNightSteps(game, characters, tonight(game), data, today, rules).map(sheetStepId)
			: undefined;
	return {
		diedTonight: diedSinceNewDay(events),
		became: new Set(today?.changes?.map((c) => c.seatId)),
		revived,
		...(order ? { order } : {})
	};
}

/** A seat's PlayerBadge text; the one helper lives with the other seat names. */
export { seatName } from '#lib/features/game/seat-label.ts';

/** A tick belongs to one night, by the number of days before it: a new day starts afresh. */
export const doneKey = (day: number, night: Night, step: { id: string }): string =>
	`${day}:${night}:${step.id}`;

/**
 * Whether a step gives its player a number, so the walk-through offers the "Your number is"
 * info token (Trevor, 2026-10-18): the step's night text says to hold up fingers (the Card
 * Counter, Piano Player and Tipster in Last Orders) or to give a finger signal. A player who
 * holds them up is giving the number, not getting it.
 */
export const givesNumber = (step: NightStep): boolean =>
	/finger signal|(^|[^y] )hold up fingers/i.test(step.reminder ?? '');

/** A suggested answer in words, for one that is not drawn as badges. */
export function answerValueText(v: AnswerValue): string {
	switch (v.kind) {
		case 'yes-no':
			return v.value ? 'Yes' : 'No';
		case 'character':
			// Drawn as a badge (the value snippet); only its id here.
			return v.value;
		case 'characters':
			// Drawn as badges (the characters snippet); only the ids here.
			return v.value.join(', ');
		case 'number':
			return String(v.value);
		case 'alignment':
			return alignmentText(v.value);
		case 'none':
			return v.reason;
	}
}

/** A General's answer in words: Good, Evil or Neither. */
export function alignmentText(value: Alignment | 'neither'): string {
	return value === 'good'
		? 'Good'
		: value === 'evil'
			? 'Evil'
			: value === 'neither'
				? 'Neither'
				: alignmentLabel(value);
}

/** Why a character of the script has no part in the night; undefined for one that wakes. */
export const outOfNight = (state: ScriptNightState): string | undefined =>
	state === 'wakes' ? undefined : t(`day.nightOut.${state}`);

/** Dusk and Dawn, which bookend the night: neither counted nor on its checklist. */
export const isBookend = (s: Pick<NightStep, 'kind' | 'id'>): boolean =>
	s.kind === 'marker' && (s.id === 'dusk' || s.id === 'dawn');

/**
 * A step's place among the night's counted steps, from 0, and how many there are. Dusk and
 * Dawn bookend the night and are not counted (Trevor, 2026-11-18: "Dawn and dusk shouldn't
 * count as night order steps"); on them `place` is -1.
 */
export function countedPlace(
	steps: readonly NightStep[],
	step: NightStep | undefined
): { place: number; of: number } {
	const counted = steps.filter((s) => !isBookend(s));
	const place = step && !isBookend(step) ? counted.findIndex((s) => s.id === step.id) : -1;
	return { place, of: counted.length };
}

/**
 * How far the bar under a step is filled, from 0 to 1, over the counted steps (Trevor,
 * 2026-11-19: "Bar should be at start and end on highest and lowest numbers"): empty on the
 * first and full on the last. Dusk and Dawn have no bar, so no fill.
 */
export function nightProgress(steps: readonly NightStep[], index: number): number {
	const { place, of } = countedPlace(steps, steps[index]);
	if (place < 0) return 0;
	return of > 1 ? place / (of - 1) : 1;
}

/**
 * Why an answer may not be the truth: the Vortox, registration. Allowed values are drawn after
 * the text, so their characters show as badges. Who made the player drunk or poisoned is the
 * step's Status, not repeated here (Trevor, 2026-10-27).
 */
export interface Flag {
	text: string;
	/** A rule that changes what may be given (the Vortox), drawn as a warning. */
	warn?: boolean;
	/** The character it is about, shown before the text (the Vortox). */
	character?: CharacterId;
	/** Players named after the text, each with their character. */
	seats?: readonly SeatId[];
	allowed?: readonly AnswerValue[];
}

/** The flags beside an answer or a picker's information (NightSuggested). */
export function flags(r: Reliability & { possible?: AnswerValue[] }, listed = false): Flag[] {
	const out: Flag[] = [];
	// A listed answer's rows already say which values the Vortox allows.
	if (r.falseBy && !listed) out.push({ text: 'must be false', warn: true, character: r.falseBy });
	// The rows say it when listed (NightReasonTag); a lone answer says it here (the Fibbin).
	if (r.mayBeFalse && !r.unreliable && !listed)
		out.push({ text: 'might be false', warn: true, character: r.mayBeFalse });
	if (r.misregister.length > 0) out.push({ text: 'Might register falsely:', seats: r.misregister });
	if (r.possible && r.possible.length > 1 && !listed)
		out.push({ text: 'Allowed:', allowed: r.possible });
	return out;
}

/** A line's eye, named for its card as the card's tile is ("You are (Imp)"). */
export function cardLabel(card: StepCard, characters: CharacterLookup): string {
	const owners = (card.filled?.characterIds ?? []).flatMap((id) => {
		const c = characters.get(id);
		return c ? [c.name] : [];
	});
	const name = owners.length
		? // eslint-disable-next-line grim/names-as-badges -- the eye's spoken name, never shown
			t('info-tokens.cardFor', { card: card.token.text, name: owners.join(', ') })
		: card.token.text;
	return `${t('show.toPlayer')}: ${name}`;
}

/**
 * Once the board's reminders mark a row, the other valid rows fold under a caret, one tap away
 * (Trevor, 2026-10-27: "When other valid info exists, but one has been marked, allow carrot
 * menu collapsing the other valid info"). `others` counts them, with "None" and "Any other";
 * nothing marked leaves every row in the list.
 */
export function fold<R extends { marked?: true }>(rows: readonly R[], extras: number) {
	const marked = rows.filter((r) => r.marked);
	const rest = marked.length > 0 ? rows.filter((r) => !r.marked) : [...rows];
	return { marked, rest, others: marked.length > 0 ? rest.length + extras : 0 };
}
