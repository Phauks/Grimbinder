/**
 * Pre-day reminders: shown after the night order, what the Storyteller should watch for
 * during the coming day, as short state-based sentences ("[Witch · Sam] has chosen
 * [Librarian · Alex]", "[Saint] is alive", "[Slayer] is poisoned") (Trevor, 2026-10-15).
 *
 * What each character shows is the `dayReminders` part of its rules block
 * (`data/parts/day-reminders.ts`). Characters without one fall back to keywords in their
 * ability text and TPI `special`, flagged `autoDetected`.
 *
 * Everything is driven by grimoire state: seats, their reminders, who is dead and (when
 * known) how they died. The app does not track day or night. The Storyteller can override
 * any generated reminder (hide or reword it) and add their own (`DayReminderOverride`).
 */
import type { Character, CharacterId, PlayerName } from '#lib/core/data/types.ts';
import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
import type { CharacterRules } from '#lib/core/data/character-rules.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import type {
	DeathCause,
	Game,
	Reminder,
	ReminderEffect,
	ReminderId,
	SeatId
} from '#lib/core/model/types.ts';
import type { DayReminderOverride } from '#lib/core/model/overrides.ts';
import {
	abilityState,
	impairmentOfLabel,
	type AbilityState,
	type Impairment
} from '#lib/core/rules/abilities/ability.ts';
import { keepsAbilityWhenDead } from '#lib/core/rules/abilities/dead-characters.ts';
import {
	DAY_GROUP_TITLES,
	DAY_GROUPS,
	type DayCondition,
	type DayGroup,
	type DayReminderRules,
	type DayReminderSpec,
	type DeathCauseMatch
} from '#lib/core/data/parts/day-reminders.ts';
import { wikiUrl } from '#lib/core/data/wiki.ts';
import { effectDayLines, type DayLineEffect } from '#lib/core/rules/reminders/reminder-effects.ts';
import { grantedWishSeats } from '#lib/core/rules/abilities/wishes.ts';
import { notDeclared } from '#lib/core/rules/jinxes/jinxes.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';

/** Defined with the model's `Seat`; re-exported here for existing imports. */

/** The parts of a seat the reminders read (the model's `Seat` fits, plus `deathCause`). */
export interface DaySeat {
	seatId: SeatId;
	playerName?: PlayerName;
	/** The character token in the grimoire; seats without one are skipped. */
	characterId?: CharacterId;
	dead: boolean;
	/**
	 * Dead, but keeps their ability (`keepsAbility`, a Minion the Vigormortis killed): the lines
	 * about their living ability still show (https://wiki.bloodontheclocktower.com/Vigormortis).
	 */
	keepsAbility?: boolean;
	deathCause?: DeathCause;
	/** With the effect the Storyteller picked for it, if any (`reminder-effects.ts`). */
	reminders: readonly (Reminder & { reminderId?: ReminderId; effect?: ReminderEffect })[];
}

export interface DayState {
	/** Seats in seating order. */
	seats: readonly DaySeat[];
	/** Fabled and Loric in play (not seated). */
	ruleCharacters?: readonly CharacterId[];
	/** Reminders placed on a Fabled or Loric (`Game.ruleReminders`): the Deus ex Fiasco's Whoopsie. */
	ruleReminders?: Readonly<Record<CharacterId, readonly Pick<Reminder, 'label'>[]>>;
	/** Character lookup (official and homebrew). */
	character: (id: CharacterId) => Character | undefined;
	overrides?: readonly DayReminderOverride[];
	/**
	 * Whether a seat's ability works (`abilityState`). Without it, only the seat's own
	 * Poisoned and Drunk tokens are read.
	 */
	ability?: (seatId: SeatId) => AbilityState;
	/** Today's nominations whose nominee chose a player (the Big Wig's speaker). */
	nominationChoices?: readonly { nominee: SeatId; chosen: SeatId }[];
	/** Values the Storyteller entered during prep (`Game.prepValues`). */
	prepValues?: Readonly<Record<string, string>>;
	/**
	 * A character's rules in this game (`rulesFor`: its optional rule and jinx patches in
	 * effect). Without it, the rules block the character carries.
	 */
	rules?: (id: CharacterId) => CharacterRules | undefined;
	/** Seats whose player has had a wish granted (`wishes.ts`), for `when.noWish`. */
	grantedWishes?: readonly SeatId[];
	/** The days begun (`game.pastDays.length`), for effects that last a day. */
	days?: number;
	/**
	 * Characters a jinx says the Storyteller doesn't declare in play (`notDeclared`: the Vizier
	 * with the Alsaahir or the Investigator), whose `announcement` lines are left out.
	 */
	notDeclared?: readonly CharacterId[];
	/** Reminders placed today by an ability use (`UseAbility`), for a line's `used` words. */
	usedToday?: readonly ReminderId[];
}

/** A badge for a character, with the seat and player name when there is one. */
export interface CharacterRef {
	characterId: CharacterId;
	seatId?: SeatId;
	playerName?: PlayerName;
}

export type ReminderSegment =
	| { kind: 'character'; ref: CharacterRef }
	| { kind: 'text'; text: string }
	/**
	 * A value the Storyteller enters during prep (`prepValueKey(characterId, key)`); `value`
	 * absent until entered, when the UI shows `placeholder`.
	 */
	| { kind: 'value'; characterId: CharacterId; key: string; placeholder: string; value?: string };

/** Where a prep value is stored in `Game.prepValues`: "yaggababble.phrase". */
export const prepValueKey = (characterId: CharacterId, key: string) => `${characterId}.${key}`;

export interface DayReminder {
	/** Stable id for overrides: the same state gives the same key. */
	key: string;
	characterId?: CharacterId;
	group: DayGroup;
	segments: ReminderSegment[];
	/** True when found by keywords in a homebrew or unlisted character's ability. */
	autoDetected: boolean;
	/** True when it depends on a death whose cause was not recorded. */
	uncertain?: boolean;
	/** The player its `target` segment names: the reminder's carrier, or a nominee's choice. */
	target?: SeatId;
	/** Set when a Storyteller override changed or added it. */
	overridden?: 'edited' | 'added';
	wiki?: string;
}

export interface DayReminderGroup {
	group: DayGroup;
	title: string;
	reminders: DayReminder[];
}

export interface DayReminders {
	groups: DayReminderGroup[];
	/** Generated reminders the Storyteller hid, so they can be shown again. */
	hidden: DayReminder[];
}

/**
 * A reminder as a written sentence (Trevor, 2026-10-18: "Is alive." not "is alive"). The day
 * view shows the leading character as the entry's heading, so `segments` here are what follows
 * it. Words that open the line get a capital; a line that starts with a badge keeps its verb
 * lower case ("[Saint] is alive."). The line ends with a full stop unless it already ends in
 * one, "!" or "?"; `stop` asks for one after a trailing badge or value, which can't hold it.
 */
export function daySentence(segments: readonly ReminderSegment[]): {
	segments: ReminderSegment[];
	stop: boolean;
} {
	const out = segments.map((s) => ({ ...s }));
	const first = out[0];
	if (first?.kind === 'text') {
		const text = first.text.trimStart();
		first.text = text.charAt(0).toUpperCase() + text.slice(1);
	}
	const last = out.at(-1);
	if (last?.kind !== 'text') return { segments: out, stop: last !== undefined };
	last.text = last.text.trimEnd();
	if (!/[.!?]$/.test(last.text)) last.text += '.';
	return { segments: out, stop: false };
}

/** A character's rules block in the day's state (`DayState.rules`). */
function ruleBlock(state: DayState, id: CharacterId): CharacterRules | undefined {
	return state.rules ? state.rules(id) : state.character(id)?.rules;
}

/** A character's `dayReminders` rules from the block it carries, outside a game (Reference). */
export function dayRulesOf(
	characterId: CharacterId,
	lookup: CharacterLookup
): DayReminderRules | undefined {
	return lookup.get(characterId)?.rules?.dayReminders;
}

/** One character's day reminders, with the wiki page to link. */
interface DayReminderEntry {
	id: CharacterId;
	wiki: string | undefined;
	impairable?: true;
	reminders: readonly DayReminderSpec[];
}

function entryOf(state: DayState, characterId: CharacterId, character: Character | undefined) {
	const rules = ruleBlock(state, characterId)?.dayReminders;
	if (!rules?.reminders?.length && !rules?.impairable) return { rules };
	const entry: DayReminderEntry = {
		id: characterId,
		wiki: character && wikiUrl(character),
		...(rules.impairable ? { impairable: true as const } : {}),
		reminders: rules.reminders ?? []
	};
	return { rules, entry };
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The model's game as `DayState` (seats in seating order), with the Storyteller's stored
 * overrides unless `overrides` is given. With `characters`, impairments come from
 * `abilityState` (sources, the Preacher, the Minstrel), not only the seat's own tokens.
 */
export function dayStateFromGame(
	game: Game,
	character: (id: CharacterId) => Character | undefined,
	overrides: readonly DayReminderOverride[] | undefined = game.dayReminderOverrides,
	characters: CharacterLookup
): DayState {
	return {
		seats: game.seating.flatMap((id) => {
			const seat = game.seats[id];
			if (!seat) return [];
			return seat.dead && characters && keepsAbilityWhenDead(game, id, characters)
				? [{ ...seat, keepsAbility: true }]
				: [seat];
		}),
		ruleCharacters: ruleCharacterIds(game),
		...(game.ruleReminders ? { ruleReminders: game.ruleReminders } : {}),
		character,
		nominationChoices: game.today.entries.flatMap((e) =>
			e.kind === 'nomination' && e.chosen ? [{ nominee: e.nominee, chosen: e.chosen }] : []
		),
		...(game.prepValues ? { prepValues: game.prepValues } : {}),
		rules: (id) => rulesFor(game, id, characters),
		grantedWishes: grantedWishSeats(game),
		days: game.pastDays.length,
		notDeclared: [...new Set(game.seating.flatMap((s) => game.seats[s]?.characterId ?? []))].filter(
			(id) => notDeclared(game, id, characters)
		),
		usedToday: game.today.entries.flatMap((e) =>
			e.kind === 'ability' && e.reminderId ? [e.reminderId] : []
		),
		...(overrides ? { overrides } : {}),
		...(characters ? { ability: (seatId: SeatId) => abilityState(game, seatId, characters) } : {})
	};
}

/** Why a living seat's ability does not work: from `state.ability`, or its own tokens. */
function seatImpairments(state: DayState, seat: DaySeat): Impairment[] {
	if (seat.dead && !seat.keepsAbility) return [];
	if (state.ability) return state.ability(seat.seatId).impairments;
	return seat.reminders.flatMap((r): Impairment[] => {
		const reason = impairmentOfLabel(r.label);
		// A token that impairs the other players, not its carrier (the Minstrel's Everyone Is Drunk).
		if (!reason || ruleBlock(state, r.characterId)?.impairs?.tokens?.[r.label]?.on === 'others')
			return [];
		return [
			{
				reason,
				source: { characterId: r.characterId },
				wiki: 'https://wiki.bloodontheclocktower.com/Glossary'
			}
		];
	});
}

const IMPAIRED_TEXT: Record<Impairment['reason'], [first: string, more: string]> = {
	poisoned: ['is poisoned', 'and poisoned'],
	drunk: ['is drunk', 'and drunk'],
	'no-ability': ['has no ability', 'and has no ability']
};

/**
 * One line saying why the seat's ability does not work, naming each source
 * ("[Sailor · Ana] is poisoned by [Poisoner · Ben]"). It replaces the character's normal
 * lines: they would be wrong while the ability does not work.
 */
function impairedLine(
	characterId: CharacterId,
	seat: DaySeat,
	impairments: readonly Impairment[],
	state: DayState,
	group: DayGroup,
	wiki: string | undefined
): DayReminder {
	const segments: ReminderSegment[] = [{ kind: 'character', ref: refFor(seat, characterId) }];
	const seen = new Set<string>();
	for (const i of impairments) {
		const key = `${i.reason}:${i.source.characterId}:${i.source.seatId ?? ''}`;
		if (seen.has(key)) continue;
		seen.add(key);
		const first = seen.size === 1;
		// Impaired by their own hidden character (its `impairs.self`), as the Drunk is:
		// "[Slayer · Ana] is really the [Drunk]".
		const source = i.source.characterId;
		const hidden = source !== characterId && ruleBlock(state, source)?.impairs?.self !== undefined;
		if (hidden && (i.source.seatId ?? seat.seatId) === seat.seatId) {
			segments.push({ kind: 'text', text: first ? 'is really the' : 'and really the' });
			segments.push({ kind: 'character', ref: refFor(seat, source) });
			continue;
		}
		segments.push({ kind: 'text', text: IMPAIRED_TEXT[i.reason][first ? 0 : 1] });
		const own = i.source.seatId === seat.seatId && i.source.characterId === characterId;
		if (!own) {
			const sourceSeat = state.seats.find((s) => s.seatId === i.source.seatId);
			segments.push({ kind: 'text', text: i.reason === 'no-ability' ? 'from' : 'by' });
			segments.push({ kind: 'character', ref: refFor(sourceSeat, i.source.characterId) });
		}
	}
	return {
		key: `${characterId}#${impairments[0].reason}@${seat.seatId}`,
		characterId,
		group,
		segments,
		autoDetected: false,
		...(wiki ? { wiki } : {})
	};
}

const EFFECT_LINES: Record<DayLineEffect, { group: DayGroup; text: string }> = {
	mad: { group: 'madness', text: 'is mad, because of' },
	'no-vote-today': { group: 'vote', text: 'may not vote today, because of' },
	dies: { group: 'execution-death', text: 'dies, because of' }
};

/**
 * A line for each effect the Storyteller picked that the day view lists (the Angel's Something
 * Bad: "[Imp · Ben] may not vote today, because of [Angel]").
 */
function effectLines(state: DayState): DayReminder[] {
	return effectDayLines(state.seats, state.days ?? 0).flatMap((line) => {
		const seat = state.seats.find((s) => s.seatId === line.seatId);
		if (!seat?.characterId) return [];
		const source = state.character(line.source);
		const wiki = source && wikiUrl(source);
		return [
			{
				key: `${line.source}#${line.kind}@${seat.seatId}`,
				characterId: seat.characterId,
				group: EFFECT_LINES[line.kind].group,
				segments: [
					{ kind: 'character', ref: refFor(seat, seat.characterId) },
					{ kind: 'text', text: EFFECT_LINES[line.kind].text },
					{ kind: 'character', ref: { characterId: line.source } }
				],
				autoDetected: false,
				...(wiki ? { wiki } : {})
			}
		];
	});
}

function refFor(seat: DaySeat | undefined, characterId: CharacterId): CharacterRef {
	return seat
		? {
				characterId,
				seatId: seat.seatId,
				...(seat.playerName ? { playerName: seat.playerName } : {})
			}
		: { characterId };
}

/** Whether `source`'s `label` reminder is on a seat, or on its own Fabled or Loric. */
function placed(state: DayState, source: CharacterId, label: string): boolean {
	if (carriers(state, source, label).length > 0) return true;
	return state.ruleReminders?.[source]?.some((r) => same(r.label, label)) ?? false;
}

/** Whether every one of `source`'s `label` tokens on a seat was placed by today's ability use. */
function placedToday(state: DayState, source: CharacterId, label: string): boolean {
	const today = state.usedToday ?? [];
	if (state.ruleReminders?.[source]?.some((r) => same(r.label, label))) return false;
	return state.seats.every((s) =>
		s.reminders.every(
			(r) =>
				r.characterId !== source ||
				!same(r.label, label) ||
				(r.reminderId !== undefined && today.includes(r.reminderId))
		)
	);
}

function carriers(state: DayState, source: CharacterId, label: string): DaySeat[] {
	return state.seats.filter((s) =>
		s.reminders.some((r) => r.characterId === source && same(r.label, label))
	);
}

/** "6 players alive", "1 player alive": an `alive` segment's words. */
export function aliveWords(count: number): string {
	return `${count} ${count === 1 ? 'player' : 'players'} alive`;
}

/** Living players, leaving out Travellers when `when.notTravellers` says they don't count. */
function aliveFor(state: DayState, when: DayCondition | undefined): number {
	return state.seats.filter(
		(s) =>
			!s.dead &&
			!(
				when?.notTravellers &&
				s.characterId &&
				state.character(s.characterId)?.type === 'traveller'
			)
	).length;
}

function fill(
	spec: DayReminderSpec,
	selfRef: CharacterRef,
	targetSeat: DaySeat | undefined,
	state: DayState,
	nomineeSeat?: DaySeat
): ReminderSegment[] {
	const values = state.prepValues ?? {};
	return spec.template.map((part): ReminderSegment => {
		if ('text' in part) return { kind: 'text', text: part.text };
		if ('alive' in part) return { kind: 'text', text: aliveWords(aliveFor(state, spec.when)) };
		if ('self' in part) return { kind: 'character', ref: selfRef };
		if ('nominee' in part)
			return { kind: 'character', ref: refFor(nomineeSeat, nomineeSeat?.characterId ?? '') };
		if ('value' in part) {
			const value = values[prepValueKey(selfRef.characterId, part.value)];
			return {
				kind: 'value',
				characterId: selfRef.characterId,
				key: part.value,
				placeholder: part.placeholder,
				...(value ? { value } : {})
			};
		}
		return { kind: 'character', ref: refFor(targetSeat, targetSeat?.characterId ?? '') };
	});
}

/**
 * Whether a death cause matches. Returns 'unknown' when no cause was recorded, so the
 * reminder still shows, flagged uncertain.
 */
function causeMatches(
	cause: DeathCause | undefined,
	wanted: readonly DeathCauseMatch[],
	state: DayState
): boolean | 'unknown' {
	if (cause === undefined) return 'unknown';
	if (wanted.includes(cause)) return true;
	return wanted.includes('demon') && state.character(cause)?.type === 'demon';
}

/** Whether `when` holds, apart from the reminder-carrier part. */
function conditionHolds(
	when: DayCondition,
	seat: DaySeat | undefined,
	state: DayState
): boolean | 'unknown' {
	const self = when.self ?? 'alive';
	const dead = seat?.dead ?? false;
	if (self === 'alive' && dead && !seat?.keepsAbility) return false;
	if (self === 'dead' && !dead) return false;
	if (when.minAlive !== undefined && aliveFor(state, when) < when.minAlive) return false;
	if (when.day !== undefined && state.days !== undefined && state.days !== when.day) return false;
	if (when.cause && seat) return causeMatches(seat.deathCause, when.cause, state);
	return true;
}

function curated(
	entry: DayReminderEntry,
	seat: DaySeat | undefined,
	state: DayState
): DayReminder[] {
	const out: DayReminder[] = [];
	const selfRef = refFor(seat, entry.id);
	const at = seat?.seatId ?? 'rule';
	const impaired = entry.impairable && seat ? seatImpairments(state, seat) : [];
	entry.reminders.forEach((spec, index) => {
		const when = spec.when ?? {};
		// The impaired line replaces the lines about the living character's ability.
		if (impaired.length > 0 && (when.self ?? 'alive') === 'alive') return;
		const holds = conditionHolds(when, seat, state);
		if (holds === false) return;
		const spent = when.noReminder && placed(state, entry.id, when.noReminder);
		// Used today: the row stays and says so (no reflow), if its rules word it.
		const usedNow =
			spent && spec.used !== undefined && placedToday(state, entry.id, when.noReminder!);
		if (spent && !usedNow) return;
		if (when.noWish && seat && state.grantedWishes?.includes(seat.seatId)) return;
		const base = {
			characterId: entry.id,
			group: spec.group,
			autoDetected: false,
			...(entry.wiki ? { wiki: entry.wiki } : {}),
			...(holds === 'unknown' ? { uncertain: true } : {})
		};
		const key = `${entry.id}#${index}@${at}`;
		if (when.nomineeChose) {
			const seatOf = (id: SeatId) => state.seats.find((s) => s.seatId === id);
			for (const choice of state.nominationChoices ?? []) {
				const target = seatOf(choice.chosen);
				if (!target) continue;
				out.push({
					...base,
					key: `${key}>${choice.nominee}>${choice.chosen}`,
					target: choice.chosen,
					segments: fill(spec, selfRef, target, state, seatOf(choice.nominee))
				});
			}
		} else if (when.reminder) {
			const targets = carriers(state, entry.id, when.reminder).filter(
				(t) => !when.targetAlive || !t.dead
			);
			const hasTarget = spec.template.some((p) => 'target' in p);
			if (hasTarget) {
				for (const target of targets) {
					out.push({
						...base,
						key: `${key}>${target.seatId}`,
						target: target.seatId,
						segments: fill(spec, selfRef, target, state)
					});
				}
			} else if (targets.length > 0) {
				out.push({ ...base, key, segments: fill(spec, selfRef, undefined, state) });
			}
		} else if (usedNow) {
			const head = spec.template[0] && 'self' in spec.template[0] ? [spec.template[0]] : [];
			const words = { ...spec, template: [...head, { text: spec.used! }] };
			out.push({ ...base, key, segments: fill(words, selfRef, undefined, state) });
		} else out.push({ ...base, key, segments: fill(spec, selfRef, undefined, state) });
	});
	if (impaired.length > 0 && seat) {
		out.push(
			impairedLine(
				entry.id,
				seat,
				impaired,
				state,
				entry.reminders[0]?.group ?? 'day-ability',
				entry.wiki
			)
		);
	}
	return out;
}

/** Keyword rules for homebrew and unlisted characters, one reminder per group. */
const HEURISTICS: readonly [DayGroup, RegExp, string][] = [
	[
		'day-ability',
		/\b(during the day|each day|once per day|today|before nominations|publicly)\b/i,
		'may act today'
	],
	['nomination', /\bnominat/i, 'affects nominations'],
	['vote', /\bvot(e|es|ed|ing)\b/i, 'affects voting'],
	['execution-death', /\b(execut\w*|exiled?|dies|die|died|death)\b/i, 'affects deaths'],
	['madness', /\bmad\b|[“"]mad[”"]/i, 'involves madness'],
	['announcement', /\b(all players (know|learn)|everyone knows?)\b/i, 'is public']
];

/** Auto-detected reminders for a character the curated list does not cover. */
export function detectDayReminders(
	character: Character,
	ref: CharacterRef = { characterId: character.id }
): DayReminder[] {
	const out: DayReminder[] = [];
	const groups = new Set<DayGroup>();
	const push = (group: DayGroup, text: string) => {
		if (groups.has(group)) return;
		groups.add(group);
		out.push({
			key: `${character.id}~${group}@${ref.seatId ?? 'rule'}`,
			characterId: character.id,
			group,
			segments: [
				{ kind: 'character', ref },
				{ kind: 'text', text }
			],
			autoDetected: true
		});
	};
	// [Brackets] are setup-only.
	const ability = character.ability.replace(/\[[^\]]*\]/g, '');
	for (const [group, pattern, text] of HEURISTICS) if (pattern.test(ability)) push(group, text);
	for (const s of character.special) {
		if (s.type === 'vote' || s.name === 'ghost-votes') push('vote', 'affects voting');
		if (s.name === 'pointing' && s.time === 'day') push('day-ability', 'may act today');
		if (s.name === 'public') push('announcement', 'is public');
	}
	return out;
}

/** Applies the Storyteller's overrides: hide, edit, add. Unknown keys are ignored. */
function applyDayOverrides(
	reminders: readonly DayReminder[],
	overrides: readonly DayReminderOverride[],
	state: Pick<DayState, 'seats'>
): { shown: DayReminder[]; hidden: DayReminder[] } {
	const hide = new Set<string>();
	const edits = new Map<string, string>();
	for (const o of overrides) {
		if (o.kind === 'hide') hide.add(o.key);
		else if (o.kind === 'edit') edits.set(o.key, o.text);
	}
	const shown: DayReminder[] = [];
	const hidden: DayReminder[] = [];
	for (const reminder of reminders) {
		if (hide.has(reminder.key)) {
			hidden.push(reminder);
			continue;
		}
		const text = edits.get(reminder.key);
		if (text === undefined) {
			shown.push(reminder);
			continue;
		}
		const badge = reminder.segments.find((s) => s.kind === 'character');
		shown.push({
			...reminder,
			segments: [...(badge ? [badge] : []), { kind: 'text', text }],
			overridden: 'edited'
		});
	}
	for (const o of overrides) {
		if (o.kind !== 'add' || hide.has(o.key)) continue;
		const seat = o.seatId ? state.seats.find((s) => s.seatId === o.seatId) : undefined;
		const characterId = o.characterId ?? seat?.characterId;
		shown.push({
			key: o.key,
			...(characterId ? { characterId } : {}),
			group: o.group,
			segments: [
				...(characterId ? [{ kind: 'character' as const, ref: refFor(seat, characterId) }] : []),
				{ kind: 'text', text: edits.get(o.key) ?? o.text }
			],
			autoDetected: false,
			overridden: 'added'
		});
	}
	return { shown, hidden };
}

/**
 * Registration interactions (a rules block's `dayReminders.interactions`) between living
 * characters in play.
 */
function interactions(state: DayState): DayReminder[] {
	const out: DayReminder[] = [];
	const living = (id: CharacterId) => state.seats.filter((s) => s.characterId === id && !s.dead);
	const registrants = new Set(state.seats.flatMap((s) => (s.characterId ? [s.characterId] : [])));
	for (const id of registrants) {
		const character = state.character(id);
		ruleBlock(state, id)?.dayReminders?.interactions?.forEach((rule, index) => {
			const others = living(rule.other);
			if (others.length === 0) return;
			if (rule.otherNoReminder && carriers(state, rule.other, rule.otherNoReminder).length > 0) {
				return;
			}
			for (const registrant of living(id)) {
				if (seatImpairments(state, registrant).length > 0) continue;
				for (const other of others) {
					out.push({
						key: `interaction#${id}.${index}@${registrant.seatId}>${other.seatId}`,
						characterId: id,
						group: rule.group,
						segments: [
							{ kind: 'character', ref: refFor(registrant, id) },
							{ kind: 'text', text: rule.text },
							{ kind: 'character', ref: refFor(other, rule.other) }
						],
						autoDetected: false,
						...(character && wikiUrl(character) ? { wiki: wikiUrl(character) } : {})
					});
				}
			}
		});
	}
	return out;
}

/** Reminders for the coming day, grouped in `DAY_GROUPS` order; empty groups left out. */
export function dayReminders(state: DayState): DayReminders {
	const all: DayReminder[] = [];
	const visit = (characterId: CharacterId, seat: DaySeat | undefined) => {
		const character = state.character(characterId);
		const { rules, entry } = entryOf(state, characterId, character);
		// A character with no ability at all (a Minion the Preacher chose) is always worth a
		// line, even when its entry is not impairable or it has nothing to watch by day.
		if (seat && !entry?.impairable) {
			const none = seatImpairments(state, seat).filter((i) => i.reason === 'no-ability');
			if (none.length > 0) {
				const group = entry?.reminders[0]?.group ?? 'day-ability';
				all.push(impairedLine(characterId, seat, none, state, group, none[0].wiki));
				return;
			}
		}
		if (entry) all.push(...curated(entry, seat, state));
		// A game's own character (Ultimate Werewolf's Villager) has its rules written out, so its
		// wording is never guessed at ("execute the Werewolves" is no day ability). One of a game from a
		// file may have none.
		else if (
			character &&
			rules?.none === undefined &&
			!seat?.dead &&
			!(character.game && character.rules)
		) {
			all.push(...detectDayReminders(character, refFor(seat, characterId)));
		}
	};
	for (const seat of state.seats) if (seat.characterId) visit(seat.characterId, seat);
	for (const id of state.ruleCharacters ?? []) visit(id, undefined);
	all.push(...interactions(state));
	all.push(...effectLines(state));
	const undeclared = (r: DayReminder) =>
		r.group === 'announcement' &&
		r.characterId !== undefined &&
		(state.notDeclared ?? []).includes(r.characterId);
	const { shown, hidden } = applyDayOverrides(
		all.filter((r) => !undeclared(r)),
		state.overrides ?? [],
		state
	);
	const groups = DAY_GROUPS.map((group) => ({
		group,
		title: DAY_GROUP_TITLES[group],
		reminders: shown.filter((r) => r.group === group)
	})).filter((g) => g.reminders.length > 0);
	return { groups, hidden };
}
