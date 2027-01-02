/** What each act does to the open table (acts.ts), as the room server plays it. */
import {
	canUndo,
	type OpenTable,
	type TableAct,
	type TableChange,
	type TableDeed,
	type TableDone,
	type TakeTo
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
	canHold,
	canStack,
	countOf,
	cutOf,
	faceUp,
	hasBack,
	MAX_PIECES,
	MAX_PILE,
	onTable,
	showsOrder,
	sizeOfPiece,
	turnsRound,
	type BagItem,
	type Piece,
	type PieceFace,
	type PieceShape,
	type PieceSides,
	type Size
} from './pieces.ts';
import { mayLook, type PilePlace } from './pile-use.ts';
import { deckFor, drawPileOf, freeBeside, pileWith, placeSeen } from './piles.ts';
import { playingCards } from './playing-cards.ts';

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

/** One nobody saw, as the log tells of it. */
const unseen = (shape: PieceShape): Pick<Piece, 'shape' | 'pile'> => ({
	shape,
	pile: [{ front: {}, back: {} }]
});
/** How its cards look from behind, when it has any. */
const backOf = ({ pile }: Pick<Piece, 'pile'>): string | undefined =>
	pile.length ? JSON.stringify(pile.at(-1)!.back) : undefined;

const sizeOf = (piece: Piece) => ({ id: piece.id, shape: piece.shape, count: countOf(piece) });

/** The place beside a piece, on whichever side there is room. */
function beside(piece: Piece, table: Size): { x: number; y: number } {
	const { x, y } = piece;
	const { width } = sizeOfPiece(piece);
	const right = onTable(x + width * 1.1, y, table);
	return right.x - x < width ? onTable(x - width * 1.1, y, table) : right;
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
	const { member, name, people, id, now, random } = actor;
	if (act.do === 'undo') {
		const last = table.log.findLast(canUndo);
		return last && { set: last.before, gone: last.added, undone: last.id };
	}
	const all = [...table.pieces.values()];
	const top = Math.max(0, ...all.map((p) => p.z)) + 1;
	const rev = table.seq + 1;
	const roomFor = (more: number) => all.length + more <= MAX_PIECES;

	/** The change with its line, about `of` as everyone saw it. */
	const done = (
		did: TableDeed,
		of: Pick<Piece, 'shape' | 'pile' | 'down' | 'use'> | undefined,
		{
			before = [],
			set = [],
			gone = [],
			added = [],
			reads,
			undone,
			count = of?.shape === 'bag' ? 1 : (of?.pile.length ?? 1)
		}: Partial<TableChange> & Partial<Pick<TableDone, 'before' | 'added' | 'count' | 'reads'>>
	): TableChange => {
		const words = of && faceUp(of).words;
		const line: TableDone = {
			id: id(),
			by: name,
			at: now,
			did,
			...(of ? { shape: of.shape } : {}),
			...(of?.use ? { as: of.use.as } : {}),
			...(words ? { words } : {}),
			...(count > 1 ? { count } : {}),
			...(reads === undefined ? {} : { reads }),
			before,
			added
		};
		return { set, gone, line, ...(undone === undefined ? {} : { undone }) };
	};

	/** Rolls these, as one line with every side that came up. */
	const roll = (dice: readonly Piece[]): TableChange | undefined => {
		const free = dice.filter(({ die, locked }) => die && !locked);
		if (!free.length) return undefined;
		const set = free.map((piece) => ({ ...piece, die: rolled(piece.die!, random), rev }));
		const reads = set.map(({ die }) => upWords(die)).join(', ');
		return done('roll', set[0], { before: free, set, count: set.length, reads });
	};
	if (act.do === 'roll-all')
		return roll(all.filter(({ holder }) => holder === undefined).sort((a, b) => a.x - b.x));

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
				? { ...base, shape: 'card', down: true, use: { as: 'draw' }, pile: deck() }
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

	const piece = table.pieces.get(act.id);
	if (!piece) return undefined;
	const before = [piece];

	/** What is left of a pile that has a use when its cards have gone: its place. */
	const emptied = (held: Piece): Piece[] => (held.use ? [{ ...piece, pile: [], rev }] : []);
	/** These cards as they lie on a pile, the same way up as it. */
	const lyingAs = (onto: Pick<Piece, 'down'>, cards: Pick<Piece, 'pile' | 'down'>): PieceSides[] =>
		!!cards.down === !!onto.down ? cards.pile : turnedOver(cards).pile;

	/** Lets go of a piece on `ontoId`, or at this place when it can't join that one. */
	const putDown = (
		held: Piece,
		{ x, y, onto: ontoId }: { x: number; y: number; onto?: string },
		alone: TableDeed,
		{ gone, added }: { gone: string[]; added: string[] }
	): TableChange => {
		const onto = ontoId === undefined ? undefined : table.pieces.get(ontoId);
		if (!onto || onto.holder !== undefined || !canStack(sizeOf(held), sizeOf(onto)))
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
				set: [{ ...onto, inside: [...(onto.inside ?? []), item], rev }, ...emptied(held)],
				gone: held.use ? [] : [piece.id]
			});
		}
		// It lies the way the pile it joins does.
		const joining = lyingAs(onto, held);
		const { as } = onto.use ?? {};
		// A card out of a hand onto cards that are face down has been shown to nobody.
		const seen = act.do === 'play' && onto.down ? unseen(held.shape) : held;
		return done(as ? (as === 'draw' ? 'draw-top' : as) : 'stack', seen, {
			before: [piece, onto],
			set: [{ ...onto, z: top, pile: [...onto.pile, ...joining], rev }, ...emptied(held)],
			gone: held.use ? [] : [piece.id]
		});
	};

	/**
	 * Puts these in the draw, discard or removed pile that goes with them, or makes that pile.
	 * `left` is what they came from as it is now, none when nothing is; `deck` the draw pile they
	 * go with.
	 */
	const putIn = (
		item: BagItem,
		to: PilePlace,
		{ left, deck, seen }: { left?: Piece; deck?: Piece; seen: Pick<Piece, 'shape' | 'pile'> }
	): TableChange | undefined => {
		const now = new Map(table.pieces);
		if (left) now.set(piece.id, left);
		else now.delete(piece.id);
		const lying = [...now.values()];
		const as = to === 'draw-top' || to === 'draw-bottom' ? 'draw' : to;
		const near = deck && now.get(deck.id);
		const mine = { ...piece, use: { as: 'draw' as const, whose: member } };
		const target = as === 'draw' ? near : pileWith(as, near ?? mine, lying);
		if (as === 'draw' ? !target : target?.id === piece.id) return undefined;
		const count = item.pile.length;
		const set = new Map<string, Piece>(left ? [[left.id, left]] : []);
		const added: string[] = [];
		if (target) {
			if (target.pile.length + count > MAX_PILE) return undefined;
			const joining = lyingAs(target, item);
			const pile =
				to === 'draw-bottom' ? [...joining, ...target.pile] : [...target.pile, ...joining];
			set.set(target.id, { ...target, pile, rev });
		} else {
			if (!roomFor(1)) return undefined;
			const beside = near ?? piece;
			const whose = beside.use?.whose;
			const made: Piece = {
				shape: item.shape,
				...cutOf(item),
				pile: lyingAs({}, item),
				id: id(),
				...(piece.holder !== undefined && !near
					? { x: table.size.width / 2, y: table.size.height / 2 }
					: freeBeside(beside, lying, table.size)),
				z: top,
				turn: beside.turn,
				use: { as, ...(whose ? { whose } : {}) }
			};
			set.set(made.id, made);
			added.push(made.id);
			// The deck it lies beside is the one to draw from, whoever made the table.
			if (near?.down && !near.use) set.set(near.id, { ...near, use: { as: 'draw' }, rev });
		}
		const lands = target ?? set.get(added[0])!;
		const before = [piece, ...set.values()].flatMap(({ id }) => table.pieces.get(id) ?? []);
		return done(to, lands.down ? seen : { shape: item.shape, pile: item.pile }, {
			before: [...new Set(before)],
			set: [...set.values()],
			gone: left ? [] : [piece.id],
			added,
			count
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
	/** The draw pile that goes with this card, out of this pile or bag unless it is all of it. */
	const deckOf = (card: Pick<Piece, 'shape' | 'pile'>, out: boolean): Piece | undefined => {
		const counted = (one: Piece) => ({ ...one, count: countOf(one) });
		const from = out || (piece.use && piece.use.as !== 'draw') ? counted(piece) : undefined;
		const others = all.filter((other) => out || other !== piece).map(counted);
		const deck = deckFor({ shape: card.shape, back: backOf(card), member, from }, others, backOf);
		return deck && table.pieces.get(deck.id);
	};
	if (act.do === 'send' && piece.holder === member) {
		const { shape, pile } = piece;
		const item = { shape: shape as BagItem['shape'], ...cutOf(piece), pile };
		return putIn(item, act.to, { deck: deckOf(piece, false), seen: unseen(shape) });
	}
	if (piece.holder !== undefined) return undefined;

	const wanted = act.do === 'deal' ? people.length : Number(act.do === 'take');
	if (piece.use?.refill && piece.pile.length < wanted) {
		const discards = pileWith('discard', piece, all);
		const has = discards?.pile.length ?? 0;
		if (discards && has && piece.pile.length + has <= MAX_PILE) {
			// What was left in it is still drawn first.
			const pile = [...shuffled(discards.pile, random), ...piece.pile];
			const spent: Piece = { ...discards, pile: [], rev };
			const pieces = new Map(table.pieces)
				.set(piece.id, { ...piece, pile, rev })
				.set(discards.id, spent);
			const change = actAtTable({ ...table, pieces }, act, actor);
			if (!change?.line) return undefined;
			const were = [piece, discards];
			const others = change.line.before.filter((p) => !were.some((was) => was.id === p.id));
			const line = { ...change.line, refilled: true as const, before: [...were, ...others] };
			const set = change.set.some((p) => p.id === spent.id) ? change.set : [...change.set, spent];
			return { ...change, set, line };
		}
	}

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
			left: pile.length || piece.use ? { ...piece, pile, rev } : undefined,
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
	/** Takes out the one at `at`; `blind` when whoever does doesn't know where in the pile it was. */
	const takeOut = (at: number, to: TakeTo, blind = false): TableChange | undefined => {
		const { left, out } = without([at]);
		const [item] = out;
		const onTop = piece.shape !== 'bag' && at === piece.pile.length - 1 && !blind;
		if (to !== 'table' && to !== 'hand') {
			if (!canHold(item.shape)) return undefined;
			const seen = onTop ? item : unseen(item.shape);
			return putIn(item, to, { left, deck: deckOf(item, true), seen });
		}
		if (!roomFor(left ? 1 : 0)) return undefined;
		if (to === 'hand' && !(canHold(item.shape) && item.pile.length === 1)) return undefined;
		const one: Piece =
			to === 'hand'
				? inHand(item, member, top)
				: { ...item, id: id(), ...beside(piece, table.size), z: top, turn: piece.turn };
		// Nobody but who drew it saw what came out of a bag, or from under a pile's top.
		const seen = to === 'table' || onTop ? item : unseen(item.shape);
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
			return putDown(piece, act, 'move', { gone: [], added: [] });
		case 'turn-over': {
			if (!hasBack(piece.shape)) return undefined;
			const over = { ...turnedOver(piece), rev };
			// The line names what everyone sees now, never what has just been hidden.
			return done('turn-over', over, { before, set: [over] });
		}
		case 'roll':
			return roll([piece]);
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
			const alone = piece.shape !== 'bag' && !piece.use && piece.pile.length < 2;
			if (alone && (act.to === 'table' || piece.locked)) return undefined;
			const [at] = places(1, act.to !== 'table');
			return at === undefined ? undefined : takeOut(at, act.to);
		}
		case 'pick': {
			if (act.rev !== (piece.rev ?? 0) || !mayLook(piece.use, member)) return undefined;
			if (act.to === 'table' && piece.shape !== 'bag' && !piece.use && piece.pile.length < 2)
				return undefined;
			const order = act.order || showsOrder(piece);
			const at = placeSeen(piece, act.at, order);
			if (at === undefined || at < 0 || at >= countOf(piece)) return undefined;
			return takeOut(at, act.to, !order);
		}
		case 'send': {
			if (piece.locked || !canHold(piece.shape) || !piece.pile.length) return undefined;
			const { shape, pile, down } = piece;
			const item: BagItem = {
				shape: shape as BagItem['shape'],
				...(down ? { down } : {}),
				...cutOf(piece),
				pile
			};
			const left = emptied(piece)[0];
			const deck = deckOf(piece, false);
			return putIn(item, act.to, { left, deck, seen: { ...item } });
		}
		case 'use': {
			if (!canHold(piece.shape)) return undefined;
			const { use: was, ...plain } = piece;
			const { use } = act;
			if (JSON.stringify(was) === JSON.stringify(use)) return undefined;
			if (use?.whose && use.whose !== was?.whose && !people.includes(use.whose)) return undefined;
			// A plain pile with nothing in it is nothing.
			if (!use && !piece.pile.length) return done('remove', piece, { before, gone: [piece.id] });
			const now: Piece = { ...plain, ...(use ? { use } : {}), rev };
			return done('use', now, { before, set: [now] });
		}
		case 'shuffle-in': {
			const deck = piece.use?.as === 'draw' ? piece : drawPileOf(piece, all);
			const discards = deck && pileWith('discard', deck, all);
			if (!deck || !discards?.pile.length || (piece !== deck && piece !== discards))
				return undefined;
			if (deck.pile.length + discards.pile.length > MAX_PILE) return undefined;
			const pile = shuffled([...deck.pile, ...discards.pile], random);
			const now: Piece = { ...deck, pile, rev };
			const set = [now, { ...discards, pile: [], rev }];
			return done('shuffle-in', now, { before: [deck, discards], set });
		}
		case 'look': {
			if (!countOf(piece) || !mayLook(piece.use, member)) return undefined;
			const did = act.order && !showsOrder(piece) ? 'look-order' : 'look';
			return done(did, piece, { count: countOf(piece) });
		}
		case 'shuffle':
			if (piece.shape === 'bag' || piece.pile.length < 2) return undefined;
			return done('shuffle', piece, {
				before,
				set: [{ ...piece, pile: shuffled(piece.pile, random), rev }]
			});
		case 'deal': {
			if (piece.shape === 'board') return undefined;
			const from = places(people.length, true);
			const { left, out } = without(from);
			if (!out.length || !roomFor(out.length)) return undefined;
			const dealt = out.map((item, i) => inHand(item, people[i], top + i));
			const { use: _use, ...cards } = piece;
			void _use;
			return done('deal', cards, {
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
