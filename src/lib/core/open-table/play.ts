/** What each act does to the open table (acts.ts), as the room server plays it. */
import {
	canUndo,
	mayRead,
	type OpenTable,
	type TableAct,
	type TableChange,
	type TableDeed,
	type TableDone
} from './acts.ts';
import {
	counted,
	NEW_CLOCK,
	rolled,
	steppedClock,
	upWords,
	type DieSides,
	type LiveParts
} from './live-parts.ts';
import {
	areasOf,
	inHiding,
	isIn,
	keptFrom,
	MAX_HIDDEN_AREAS,
	mayChangeArea,
	type HiddenArea
} from './hidden-areas.ts';
import {
	canHold,
	canStack,
	countOf,
	cutOf,
	faceUp,
	hasBack,
	insideTray,
	MAX_PIECES,
	MAX_PILE,
	onTable,
	onTheTable,
	sizeOfPiece,
	trayUnder,
	turnsRound,
	type BagItem,
	type Piece,
	type PieceFace,
	type PieceShape,
	type PieceSides
} from './pieces.ts';
import { playingCards } from './playing-cards.ts';
import { sortDice } from './sort-dice.ts';
import { knowsOf } from './told.ts';

/** Who acts, and what the room server gives the table: ids, the time and chance. */
export interface TableActor {
	/** Their member id, which is whose hand is theirs. */
	member: string;
	/** Their name, for the log. */
	name: string;
	/** Everyone here to be dealt to, by member id. */
	people: readonly string[];
	id: () => string;
	now: number;
	random: () => number;
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/** What is on each side of a new piece: a card has a plain back, the rest are the same colour. */
function newSides(shape: PieceShape, words: string, colour: string): PieceSides {
	const front: PieceFace = { colour, ...(words ? { words } : {}) };
	return { front, back: shape === 'card' ? {} : { colour } };
}

/** What a new piece of this shape reads. */
function newParts(shape: PieceShape, sides: DieSides = 6): LiveParts {
	if (shape === 'die') return { die: { sides, up: sides - 1 } };
	if (shape === 'counter') return { counter: 0 };
	return shape === 'clock' ? { clock: NEW_CLOCK } : {};
}

/** Presses of one counter this close together are one line of the log. */
const COUNTING_MS = 10_000;

/** A pile turned over is upside down too, so what was at its bottom is on top. */
function turnedOver<T extends Pick<Piece, 'pile' | 'down'>>(piece: T): T {
	const { down, ...rest } = piece;
	return {
		...rest,
		...(down ? {} : { down: true as const }),
		pile: piece.pile.toReversed()
	} as T;
}

const sizeOf = (piece: Piece) => ({ id: piece.id, shape: piece.shape, count: countOf(piece) });

/**
 * The place beside a piece, on whichever side there is room: in the same hidden areas, or half on
 * it where there is no room in them, so what is taken from a pile in one is never shown by it.
 */
function beside(piece: Piece, table: OpenTable): { x: number; y: number } {
	const { x, y } = piece;
	const { width } = sizeOfPiece(piece);
	const at = (widths: number) => onTable(x + width * widths, y, table.size);
	const [right, left] = [at(1.1), at(-1.1)];
	const sides = right.x - x < width ? [left, right] : [right, left];
	const areas = areasOf(table, piece);
	const alike = (place: { x: number; y: number }) => sameAreas(areas, areasOf(table, place));
	return [...sides, at(0.5), at(-0.5), at(0.1), at(-0.1)].find(alike) ?? { x, y };
}

const sameSize = (one: Pick<HiddenArea, 'width' | 'height' | 'angle'>, other: typeof one) =>
	one.width === other.width && one.height === other.height && one.angle === other.angle;

const sameAreas = (some: readonly HiddenArea[], others: readonly HiddenArea[]) =>
	some.length === others.length && some.every((area) => others.includes(area));

/**
 * A piece that comes out of a hidden area has another id from then on, as a card played from a
 * hand has, so a device that never saw into it can't tell which of those that went in it was.
 */
function outOfHiding(table: OpenTable, change: TableChange, id: () => string): TableChange {
	const { line } = change;
	// An area that moves takes its pieces along, so none of them comes out.
	if (!line || !table.hidden?.length || change.hidden) return change;
	const renamed = new Map<string, string>();
	const set = change.set.map((piece) => {
		const was = line.before.find((before) => before.id === piece.id);
		if (!was || !inHiding(table, was) || piece.holder !== undefined) return piece;
		const now = areasOf(table, piece);
		if (areasOf(table, was).every((area) => now.includes(area))) return piece;
		renamed.set(piece.id, id());
		return { ...piece, id: renamed.get(piece.id)! };
	});
	if (!renamed.size) return change;
	return {
		...change,
		set,
		gone: [...change.gone, ...renamed.keys()],
		line: { ...line, added: [...line.added, ...renamed.values()] }
	};
}

/**
 * The table after `act`, or none where it changes nothing: a piece that has gone, a locked one, a
 * piece in someone else's hand, a table that is full.
 */
export function actAtTable(
	table: OpenTable,
	act: TableAct,
	actor: TableActor
): TableChange | undefined {
	const change = changeOf(table, act, actor);
	return change && outOfHiding(table, readBy(table, act, change, actor), actor.id);
}

/**
 * The change with who may read its line: only those who are told of one of the pieces it was done
 * with, before or after, so that the log never counts what someone keeps to themselves.
 */
function readBy(
	table: OpenTable,
	act: TableAct,
	change: TableChange,
	{ member, people }: TableActor
): TableChange {
	const { line } = change;
	if (!line || change.hidden) return change;
	const looked = act.do === 'look' ? table.pieces.get(act.id) : undefined;
	const touched = [...line.before, ...change.set, ...(looked ? [looked] : [])];
	if (!touched.length) return change;
	const only = people.filter((who) => who === member || touched.some(knowsOf(table, who)));
	return only.length === people.length ? change : { ...change, line: { ...line, only } };
}

/**
 * The last thing done that this person may take back. What they aren't told of isn't theirs to,
 * and neither is anything before it that was done with the same pieces.
 */
function lastOf(table: OpenTable, own: (line: TableDone) => boolean): TableDone | undefined {
	const idsOf = ({ before, added }: TableDone) => [...before.map(({ id }) => id), ...added];
	const passed = new Set<string>();
	for (const line of table.log.toReversed()) {
		if (!canUndo(line)) continue;
		if (own(line)) return idsOf(line).some((id) => passed.has(id)) ? undefined : line;
		for (const id of idsOf(line)) passed.add(id);
	}
	return undefined;
}

function changeOf(
	table: OpenTable,
	act: TableAct,
	{ member, name, people, id, now, random }: TableActor
): TableChange | undefined {
	const { hidden: areas = [], seating } = table;
	const mayChange = (area: HiddenArea) => mayChangeArea(area, member, people, seating);
	if (act.do === 'undo') {
		// What hides something from this person isn't theirs to take back.
		const own = ({ hidden }: TableDone) =>
			!hidden || areas.every((area) => hidden.includes(area) || mayChange(area));
		const last = lastOf(table, (line) => own(line) && mayRead(line, member));
		if (!last) return undefined;
		const { before, added, hidden } = last;
		return { set: before, gone: added, undone: last.id, ...(hidden ? { hidden } : {}) };
	}
	const unseen = keptFrom(table, member);
	const all = [...table.pieces.values()];
	const top = Math.max(0, ...all.map((p) => p.z)) + 1;
	const rev = table.seq + 1;
	const roomFor = (more: number) => all.length + more <= MAX_PIECES;

	/** The change with its line, about `of` as everyone saw it. */
	const done = (
		did: TableDeed,
		of: Pick<Piece, 'shape' | 'pile' | 'down'> | undefined,
		{
			before = [],
			set = [],
			gone = [],
			added = [],
			reads,
			undone,
			secret = [...before, ...set].some((piece) => inHiding(table, piece)),
			count = of?.shape === 'bag' ? 1 : (of?.pile.length ?? 1)
		}: Partial<TableChange> &
			Partial<Pick<TableDone, 'before' | 'added' | 'count' | 'reads'>> & {
				/** It was done in a hidden area, so the log, which everyone reads, tells no more than what. */
				secret?: boolean;
			}
	): TableChange => {
		const words = of && !secret && faceUp(of).words;
		const line: TableDone = {
			id: id(),
			by: name,
			at: now,
			did,
			...(of ? { shape: of.shape } : {}),
			...(words ? { words } : {}),
			...(count > 1 && !secret ? { count } : {}),
			...(reads === undefined || secret ? {} : { reads }),
			before,
			added
		};
		return { set, gone, line, ...(undone === undefined ? {} : { undone }) };
	};

	/** Changes the hidden areas, with a line everyone reads. */
	const hide = (
		did: TableDeed,
		next: readonly HiddenArea[],
		moved: Pick<TableDone, 'before'> & Pick<TableChange, 'set'> = { before: [], set: [] }
	): TableChange => {
		const { line, ...change } = done(did, undefined, moved);
		return { ...change, hidden: next, line: { ...line!, hidden: areas } };
	};

	/** Rolls these, as one line with every side that came up. */
	const roll = (dice: readonly Piece[], big?: boolean): TableChange | undefined => {
		if (!dice.length) return undefined;
		const set = dice.map((piece) => ({ ...piece, die: rolled(piece.die!, random, big), rev }));
		// The log tells of those everyone sees, when there are any.
		const open = set.filter((piece) => !inHiding(table, piece));
		const told = open.length ? open : set;
		const reads = told.map(({ die }) => upWords(die!)).join(', ');
		const secret = !open.length;
		return done('roll', told[0], { before: [...dice], set, count: told.length, reads, secret });
	};
	/** Those of these on the table that can be moved, or every one, from left to right. */
	const looseDice = (ids?: readonly string[]) =>
		all
			.filter(
				(piece) =>
					piece.die &&
					piece.holder === undefined &&
					!piece.locked &&
					(!ids || ids.includes(piece.id)) &&
					!unseen(piece)
			)
			.sort((a, b) => a.x - b.x);
	if (act.do === 'roll') return roll(looseDice(act.ids), act.big);

	if (act.do === 'sort') {
		// Lined up, those in a hidden area could end outside it.
		const before = looseDice(act.ids).filter((piece) => !inHiding(table, piece));
		const asLying = (piece: Piece) => ({ ...piece, width: sizeOfPiece(piece).width });
		const trayOf = (piece: Piece) => trayUnder(piece, all);
		const set = [...Map.groupBy(before, trayOf)].flatMap(([tray, dice]) => {
			const others = all.filter((p) => p.die && p.holder === undefined && !dice.includes(p));
			const places = sortDice(
				dice.map((piece) => ({ ...asLying(piece), sides: piece.die!.sides, up: piece.die!.up })),
				tray ? insideTray(tray) : { left: 0, top: 0, ...table.size },
				others.map(asLying)
			);
			return dice.map((piece): Piece => {
				const { x, y } = places.get(piece.id)!;
				return { ...piece, ...onTable(x, y, table.size), turn: 0 };
			});
		});
		const moved = set.some(({ id, x, y }) => {
			const was = table.pieces.get(id)!;
			return was.x !== x || was.y !== y;
		});
		return moved ? done('sort', set[0], { before, set, count: set.length }) : undefined;
	}

	if (act.do === 'settle') {
		// Only after the roll they are of, so a die moved or rolled since stays as it is.
		const set = act.dice.flatMap(({ id, rolls, x, y }): Piece[] => {
			const piece = table.pieces.get(id);
			if (piece?.die?.rolls !== rolls || piece.holder !== undefined || piece.locked) return [];
			// A die neither rolls out of a hidden area nor into one.
			if (!sameAreas(areasOf(table, piece), areasOf(table, { x, y }))) return [];
			return [{ ...piece, x, y }];
		});
		return set.length ? { set, gone: [] } : undefined;
	}

	if (act.do === 'add' && act.shape === 'die') {
		// Dice never make a pile, so several lie in a row.
		if (!roomFor(act.count)) return undefined;
		const apart = sizeOfPiece({ shape: 'die' }).width * 1.2;
		const set = Array.from({ length: act.count }, (_, i): Piece => ({
			id: id(),
			shape: 'die',
			...onTable(act.x + (i - (act.count - 1) / 2) * apart, act.y, table.size),
			z: top + i,
			turn: 0,
			...newParts('die', act.sides),
			pile: [newSides('die', act.words, act.colour)]
		}));
		return done('add', set[0], { set, added: set.map((die) => die.id), count: set.length });
	}

	if (act.do === 'add' || act.do === 'add-deck') {
		if (!roomFor(1)) return undefined;
		const { x, y } = act;
		const base = { id: id(), x, y, z: top, turn: 0 };
		const deck = () => shuffled(playingCards(), random);
		const piece: Piece =
			act.do === 'add-deck'
				? { ...base, shape: 'card', down: true, pile: deck() }
				: {
						...base,
						shape: act.shape,
						...newParts(act.shape),
						// Only cards and tokens are ever in a pile.
						pile: Array.from({ length: canHold(act.shape) ? act.count : 1 }, () =>
							newSides(act.shape, act.words, act.colour)
						)
					};
		return done('add', piece, { set: [piece], added: [piece.id] });
	}

	if (act.do === 'collect') {
		const held = all.filter((piece) => piece.holder !== undefined);
		if (!held.length) return undefined;
		const set: Piece[] = [];
		for (const shape of ['card', 'token'] as const) {
			const those = held.filter((piece) => piece.shape === shape);
			const sides = those.flatMap((piece) => piece.pile);
			for (let from = 0; from < sides.length; from += MAX_PILE) {
				// As big as the first of them: a table's cards are mostly one size.
				const { width } = sizeOfPiece(those[0]);
				const place = onTable(act.x + set.length * width * 1.1, act.y, table.size);
				const pile = shuffled(sides.slice(from, from + MAX_PILE), random);
				set.push({
					id: id(),
					shape,
					...cutOf(those[0]),
					...place,
					z: top + set.length,
					turn: 0,
					down: true,
					pile
				});
			}
		}
		return done('collect', undefined, {
			before: held,
			set,
			gone: held.map((piece) => piece.id),
			added: set.map((piece) => piece.id)
		});
	}

	if (act.do === 'area-add') {
		if (areas.length >= MAX_HIDDEN_AREAS) return undefined;
		const { do: did, people: seen, ...shape } = act;
		return hide(did, [...areas, { ...shape, id: id(), seers: { people: seen } }]);
	}
	if (
		act.do === 'area-move' ||
		act.do === 'area-show' ||
		act.do === 'area-tell' ||
		act.do === 'area-remove'
	) {
		const area = areas.find((one) => one.id === act.id);
		if (!area || !mayChange(area)) return undefined;
		const others = areas.filter((one) => one !== area);
		if (act.do === 'area-remove') return hide(act.do, others);
		const { do: did, ...what } = act;
		const { seers, known } = area;
		if ('known' in what) return hide(did, [...others, { ...area, known: what.known }]);
		const next =
			'people' in what
				? { ...area, seers: { people: what.people } }
				: { ...what, seers, ...(known ? { known } : {}) };
		if ('people' in what || !sameSize(area, what)) return hide(did, [...others, next]);
		// Moved as it is, it takes what is in it along, so that shows nobody what it hides.
		const before = all.filter((piece) => onTheTable(piece) && isIn(piece, area));
		const set = before.map((piece) => {
			const at = onTable(piece.x + what.x - area.x, piece.y + what.y - area.y, table.size);
			return { ...piece, ...at };
		});
		return hide(did, [...others, next], { before, set });
	}

	const piece = table.pieces.get(act.id);
	if (!piece || unseen(piece)) return undefined;
	const before = [piece];

	/** Lets go of a piece on `ontoId`, or at this place when it can't join that one. */
	const putDown = (
		held: Piece,
		{ x, y, onto: ontoId }: { x: number; y: number; onto?: string },
		alone: TableDeed,
		{ gone, added }: { gone: string[]; added: string[] }
	): TableChange => {
		const onto = ontoId === undefined ? undefined : table.pieces.get(ontoId);
		if (!onto || onto.holder !== undefined || unseen(onto) || !canStack(sizeOf(held), sizeOf(onto)))
			return done(alone, held, { before, set: [{ ...held, x, y, z: top }], gone, added });
		if (onto.shape === 'bag') {
			const item: BagItem = {
				shape: held.shape as BagItem['shape'],
				...(held.down ? { down: true } : {}),
				...cutOf(held),
				...(held.guid === undefined ? {} : { guid: held.guid }),
				pile: held.pile
			};
			return done('put-in', held, {
				before: [piece, onto],
				set: [{ ...onto, inside: [...(onto.inside ?? []), item], rev }],
				gone: [piece.id]
			});
		}
		// It lies the way the pile it joins does.
		const joining = !!held.down === !!onto.down ? held : turnedOver(held);
		return done('stack', held, {
			before: [piece, onto],
			set: [{ ...onto, z: top, pile: [...onto.pile, ...joining.pile], rev }],
			gone: [piece.id]
		});
	};

	if (act.do === 'play') {
		if (piece.holder !== member) return undefined;
		const { holder: _holder, down: _down, ...rest } = piece;
		void [_holder, _down];
		// Another id, so nobody can tell which card of a hand this was.
		const played: Piece = { ...rest, id: id(), turn: 0, ...(act.down ? { down: true } : {}) };
		return putDown(played, act, 'play', { gone: [piece.id], added: [played.id] });
	}
	if (piece.holder !== undefined) return undefined;

	/** What is left of the pile or the bag without those at `places`, and those, in their order. */
	const without = (places: readonly number[]): { left: Piece | undefined; out: BagItem[] } => {
		const rest = <T>(items: readonly T[]) => items.filter((_, at) => !places.includes(at));
		if (piece.shape === 'bag') {
			const inside = piece.inside ?? [];
			return {
				left: { ...piece, inside: piece.endless ? inside : rest(inside), rev },
				out: places.map((at) => inside[at])
			};
		}
		const pile = rest(piece.pile);
		const shape = piece.shape;
		const down = piece.down ? { down: true as const } : {};
		return {
			left: pile.length ? { ...piece, pile, rev } : undefined,
			out: places.map((at) => ({ shape, ...down, ...cutOf(piece), pile: [piece.pile[at]] }))
		};
	};
	/** The places to take from, the next one first: a pile's top, or any in a bag. */
	const places = (count: number, holdable: boolean): number[] => {
		if (piece.shape !== 'bag')
			return piece.pile
				.map((_, at) => at)
				.reverse()
				.slice(0, count);
		const fit = (piece.inside ?? []).flatMap((item, at) =>
			!holdable || (canHold(item.shape) && item.pile.length === 1) ? [at] : []
		);
		return shuffled(fit, random).slice(0, count);
	};
	const inHand = (item: BagItem, holder: string, z: number): Piece => ({
		id: id(),
		shape: item.shape,
		...cutOf(item),
		x: 0,
		y: 0,
		z,
		turn: 0,
		holder,
		pile: item.pile
	});
	const takeOut = (at: number, to: 'table' | 'hand'): TableChange | undefined => {
		const { left, out } = without([at]);
		const [item] = out;
		if (!roomFor(left ? 1 : 0)) return undefined;
		if (to === 'hand' && !(canHold(item.shape) && item.pile.length === 1)) return undefined;
		const one: Piece =
			to === 'hand'
				? inHand(item, member, top)
				: { ...item, id: id(), ...beside(piece, table), z: top, turn: piece.turn };
		// Nobody but who drew it saw what came out of a bag, or from under a pile's top.
		const seen =
			to === 'table' || (piece.shape !== 'bag' && at === piece.pile.length - 1)
				? item
				: { shape: item.shape, pile: [{ front: {}, back: {} }] };
		return done(to === 'hand' ? 'draw' : 'take', seen, {
			before,
			set: left ? [left, one] : [one],
			gone: left ? [] : [piece.id],
			added: [one.id]
		});
	};

	switch (act.do) {
		case 'move':
			if (piece.locked) return undefined;
			if (piece.shape === 'tray') {
				// The dice in it come along.
				const { x, y } = onTable(act.x, act.y, table.size);
				const inside = all.filter((p) => p.die && !p.locked && trayUnder(p, all) === piece);
				const along = inside.map((die) => ({
					...die,
					...onTable(die.x + x - piece.x, die.y + y - piece.y, table.size)
				}));
				const moved = { ...piece, x, y, z: top };
				return done('move', piece, { before: [piece, ...inside], set: [moved, ...along] });
			}
			return putDown(piece, act, 'move', { gone: [], added: [] });
		case 'turn-over': {
			if (!hasBack(piece.shape)) return undefined;
			const over = { ...turnedOver(piece), rev };
			// The line names what everyone sees now, never what has just been hidden.
			return done('turn-over', over, { before, set: [over] });
		}
		case 'side': {
			const { die } = piece;
			if (!die || piece.locked || act.up < 0 || act.up >= die.sides || act.up === die.up)
				return undefined;
			const turned = { ...die, up: act.up };
			return done('side', piece, {
				before,
				set: [{ ...piece, die: turned, rev }],
				reads: upWords(turned)
			});
		}
		case 'count': {
			if (piece.counter === undefined) return undefined;
			const counter = counted(piece.counter + act.by);
			if (counter === piece.counter) return undefined;
			const last = table.log.at(-1);
			const same =
				last?.did === 'count' &&
				canUndo(last) &&
				last.by === name &&
				now - last.at < COUNTING_MS &&
				last.before[0]?.id === piece.id;
			return done('count', piece, {
				before: same ? last.before : before,
				set: [{ ...piece, counter, rev }],
				reads: String(counter),
				...(same ? { undone: last.id } : {})
			});
		}
		case 'clock': {
			if (!piece.clock) return undefined;
			const clock = steppedClock(piece.clock, act.step, now);
			if (clock === piece.clock) return undefined;
			const { to } = act.step;
			return done(to === 'go' || to === 'pause' ? `clock-${to}` : 'clock-set', piece, {
				before,
				set: [{ ...piece, clock, rev }]
			});
		}
		case 'rotate':
			if (!turnsRound(piece.shape)) return undefined;
			return done('rotate', piece, { before, set: [{ ...piece, turn: (piece.turn + 1) % 4 }] });
		case 'take': {
			// The last of a pile is the piece itself, which is on the table already.
			if (act.to === 'table' && piece.shape !== 'bag' && piece.pile.length < 2) return undefined;
			if (piece.locked && countOf(piece) < 2 && piece.shape !== 'bag') return undefined;
			const [at] = places(1, act.to === 'hand');
			return at === undefined ? undefined : takeOut(at, act.to);
		}
		case 'pick': {
			if (act.rev !== (piece.rev ?? 0) || act.at < 0 || act.at >= countOf(piece)) return undefined;
			if (act.to === 'table' && piece.shape !== 'bag' && piece.pile.length < 2) return undefined;
			return takeOut(act.at, act.to);
		}
		case 'look':
			return countOf(piece)
				? done('look', piece, { count: countOf(piece), secret: inHiding(table, piece) })
				: undefined;
		case 'shuffle':
			if (piece.shape === 'bag' || piece.pile.length < 2) return undefined;
			return done('shuffle', piece, {
				before,
				set: [{ ...piece, pile: shuffled(piece.pile, random), rev }]
			});
		case 'deal': {
			if (piece.shape === 'board' || piece.shape === 'tray') return undefined;
			const from = places(people.length, true);
			const { left, out } = without(from);
			if (!out.length || !roomFor(out.length)) return undefined;
			const dealt = out.map((item, i) => inHand(item, people[i], top + i));
			return done('deal', piece, {
				before,
				set: left ? [left, ...dealt] : dealt,
				gone: left ? [] : [piece.id],
				added: dealt.map(({ id }) => id),
				count: dealt.length
			});
		}
		case 'lock': {
			if (!!piece.locked === act.on) return undefined;
			const { locked: _locked, ...rest } = piece;
			void _locked;
			return done(act.on ? 'lock' : 'unlock', piece, {
				before,
				set: [act.on ? { ...rest, locked: true } : rest]
			});
		}
		case 'remove':
			return piece.locked ? undefined : done('remove', piece, { before, gone: [piece.id] });
	}
}
