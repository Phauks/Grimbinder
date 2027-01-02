/**
 * A roll of dice, worked out as real ones move: thrown one way, they tumble over the table, knock
 * into each other, lose speed and lie still; in a dice tray they are `flung` across it and come
 * back off its sides. Nothing draws a die anywhere (Trevor, 2027-01-01: "they go back and forth?
 * It doesn't feel like real dice rolling").
 *
 * The room has already picked which side comes up (play.ts). A die may be turned onto any of its
 * other sides and still fill the same space (`turns` in solids.ts), so it falls the same way
 * whichever number is where. Each die therefore flies one stretch through the air with a slightly
 * other spin, as even as the one it had, and comes down turned so that the side picked ends on
 * top. Nothing else is put right, so dice never go through each other (`overlap.ts` looks at every
 * throw).
 */
import {
	Body,
	ContactMaterial,
	ConvexPolyhedron,
	type GSSolver,
	Material,
	Plane,
	Vec3,
	World
} from 'cannon-es';
import type { DieSides } from '../live-parts.ts';
import { overlap, waysOf } from './overlap.ts';
import {
	after,
	between,
	cross,
	dot,
	heftOf,
	lyingTurn,
	plus,
	restingHeight,
	scaled,
	solidOf,
	turned,
	upAt,
	type Turn,
	type Vector
} from './solids.ts';

export interface LyingDie {
	sides: DieSides;
	/** How far its corners are from its middle. */
	radius: number;
	/** Where it is now, and how it lies. */
	place: Vector;
	turn: Turn;
}

export interface ThrownDie extends LyingDie {
	/** The side that comes up, counted from 0. */
	up: number;
	/** Where it belongs on the table, which it stays near outside a tray. */
	home: { x: number; y: number };
}

/** What dice bounce off: the sides of a dice tray, or the table's edge. */
export interface Walls {
	left: number;
	right: number;
	bottom: number;
	top: number;
}

/** Where one die is at every step of a roll. */
export interface Flight {
	/** x, y and z. */
	places: Float32Array;
	/** x, y, z and w. */
	turns: Float32Array;
}

export interface Throw {
	flights: Flight[];
	/** Of every flight. */
	steps: number;
}

export const STEPS_A_SECOND = 120;
const STEP = 1 / STEPS_A_SECOND;
/**
 * All of these are at a die's radius of 1, a second. Real gravity would be about 700 for a die of
 * 16 mm, which is over before it can be followed on a screen; this still looks heavy.
 */
const PULL = 200;
/** How high it is thrown, how fast it goes along, and how fast it turns for that. */
const THROWN = { up: { least: 24, most: 31 }, along: { least: 9, most: 14 }, tumble: 1.25 };
const FLUNG = { up: { least: 24, most: 34 }, along: { least: 20, most: 46 }, tumble: 0.62 };
/** A coin is tossed: higher, and turning faster than it goes. */
const TOSSED = { up: 1.5, along: 0.5, tumble: 2.6 };
/** How far off its way each goes, in radians, and off the spin that goes with it. */
const ASIDE = 0.3;
const AWRY = 0.35;
/**
 * How it grips and bounces. The library works out a die's grip from its weight alone, though it
 * is pressed down many times harder as it lands: GRIP is how much harder at most, which goes with
 * how fast the fastest of them still is. Once slow, one that leans on another slips flat.
 */
const TABLE = { friction: 0.45, restitution: 0.32 };
/** Smooth, so that none is held up leaning on another or on a side of the tray. */
const DICE = { friction: 0.01, restitution: 0.4 };
const SIDES = { friction: 0.01, restitution: 0.45 };
const GRIP = { least: 0.2, most: 14, from: 9 };
/** What is left of its spin after each step: a little is lost to the table as it turns on it. */
const KEPT = 0.996;
const LONGEST = 3 * STEPS_A_SECOND;
/** Slower than this for so many steps it lies still; one about to tip over is slow at first. */
const STILL_AT = 0.4;
const STILL_FOR = 12;
/**
 * How closely a throw is worked out: the `parts` each step is cut into, so that a knock is caught
 * before it goes deep, the `rounds` its knocks are evened out in, how many are tried for one where
 * every die lies flat and none was in another, from which one on a leaning die is knocked, and how
 * good is `good` enough. Many dice take a phone long, so those get less of it.
 */
const FEW = { parts: 4, rounds: 14, tries: 10, knocked: 5, good: 0.05 };
const MANY = { parts: 3, rounds: 8, tries: 3, knocked: 0, good: 0.12 };
const howFor = (count: number): typeof FEW => (count <= 7 ? FEW : MANY);
/**
 * What more than this takes to work out would keep a phone waiting, so each is tossed where it lies
 * instead: ten six-sided dice, or six of the kinds with other corners to work out.
 */
const MOST_THROWN = 10;
const workOf = ({ sides }: ThrownDie): number => (sides === 6 || sides === 2 ? 1 : 1.5);
/** At most this, for one where every die lies flat and none is seen in another. */
const MOST_TRIES = 12;
const FAIR = 0.2;
/** What nobody can see, of a radius. */
const UNSEEN = 0.07;
/** What each radian a second that its spin is changed in the air counts for beside that. */
const ODD = 0.001;
/** How far one may rock back onto its side, in radii (Trevor: "they go back and forth?"). */
const ROCKS = 0.8;

/** Numbers from 0 to 1 that are the same for the same seed (mulberry32). */
export function chances(seed: number): () => number {
	let state = seed | 0;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
		mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
		return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
	};
}

/**
 * Sines differ in their last digit from browser to browser, which a tumble makes much of. Without
 * it the rest is sums and roots, the same everywhere, so everyone sees the same roll.
 */
const plain = (value: number): number => Math.round(value * 1e6) / 1e6;
const vector = ([x, y, z]: Vector): Vec3 => new Vec3(plain(x), plain(y), plain(z));

/** A die of this many sides is so nearly round that its knocks are looked for on its flat sides. */
const ROUND = 10;
const shapes = new Map<string, ConvexPolyhedron>();
function shapeOf(sides: DieSides, size: number): ConvexPolyhedron {
	const key = `${sides} ${size}`;
	const known = shapes.get(key);
	if (known) return known;
	const { corners, flats } = solidOf(sides);
	const shape = new ConvexPolyhedron({
		vertices: corners.map(([x, y, z]) => vector([x * size, y * size, z * size])),
		faces: flats.map((flat) => [...flat]),
		// Each way once: a die of six has three, not twelve, to look along.
		axes: waysOf(sides).outs.map(vector)
	});
	// These are so nearly round that only their flat sides matter to a knock.
	if (sides >= ROUND) shape.uniqueEdges.length = 0;
	shapes.set(key, shape);
	return shape;
}

const MATERIALS = {
	table: new Material('table'),
	sides: new Material('sides'),
	die: new Material('die')
};
/** A wall or the table, by the turn from facing up. */
function wall(world: World, material: Material, place: Vector, turn: Turn): Body {
	const body = new Body({ mass: 0, material, shape: new Plane() });
	body.position.set(...place);
	body.quaternion.set(...turn);
	world.addBody(body);
	return body;
}

/** One die's way, and when it was up in the air on its own. */
interface Fallen extends Flight {
	/** For every step, whether it touched anything in it. */
	touched: boolean[];
	/** How it spun after every step. */
	spins: Vector[];
	/** It touched another die or a side. */
	met: boolean;
}

/** Where they are at every step, until they lie still. */
function fall(
	dice: readonly ThrownDie[],
	lying: readonly LyingDie[],
	unit: number,
	{ walls, flung }: { walls?: Walls; flung?: boolean },
	chance: () => number,
	{ parts, rounds }: typeof FEW,
	/** Whether one that doesn't lie flat is knocked, as people do, rather than all thrown again. */
	knocked: boolean
): { flights: Fallen[]; steps: number; flat: boolean } {
	const { table, sides: upright, die } = MATERIALS;
	const world = new World({
		gravity: new Vec3(0, 0, -PULL),
		frictionGravity: new Vec3()
	});
	(world.solver as GSSolver).iterations = rounds;
	const hard = { contactEquationStiffness: 3e8, contactEquationRelaxation: 3 };
	world.addContactMaterial(new ContactMaterial(table, die, { ...TABLE, ...hard }));
	world.addContactMaterial(new ContactMaterial(upright, die, { ...SIDES, ...hard }));
	world.addContactMaterial(new ContactMaterial(die, die, { ...DICE, ...hard }));
	const ground = wall(world, table, [0, 0, 0], [0, 0, 0, 1]);
	if (walls) {
		const half = plain(Math.SQRT1_2);
		wall(world, upright, [walls.left / unit, 0, 0], [0, half, 0, half]);
		wall(world, upright, [walls.right / unit, 0, 0], [0, -half, 0, half]);
		wall(world, upright, [0, walls.bottom / unit, 0], [-half, 0, 0, half]);
		wall(world, upright, [0, walls.top / unit, 0], [half, 0, 0, half]);
	}
	for (const { sides, radius, place, turn } of lying) {
		const body = new Body({ mass: 0, material: die, shape: shapeOf(sides, plain(radius / unit)) });
		body.position.copy(vector([place[0] / unit, place[1] / unit, place[2] / unit]));
		body.quaternion.set(...turn);
		world.addBody(body);
	}
	const how = flung ? FLUNG : THROWN;
	const within = ({ least, most }: { least: number; most: number }) =>
		least + chance() * (most - least);
	const middle = (at: 0 | 1) => dice.reduce((sum, { place }) => sum + place[at], 0) / dice.length;
	// Across the tray, or over the table to where there is the most room, give or take.
	const room = walls ?? { left: -1, right: 1, bottom: -1, top: 1 };
	const aim = ([room.left + room.right, room.bottom + room.top] as const).map((both, at) => {
		const size = at ? room.top - room.bottom : room.right - room.left;
		return both / 2 - (walls ? middle(at as 0 | 1) : 0) + (chance() - 0.5) * size * 0.7;
	});
	const way = Math.atan2(aim[1], aim[0]);
	// Those in front go fastest, so that none runs into the next one as they all set off.
	const ahead = ({ place }: ThrownDie) =>
		plain(Math.cos(way) * place[0] + Math.sin(way) * place[1]);
	const front = Math.max(...dice.map(ahead));
	const length = front - Math.min(...dice.map(ahead));
	const bodies = dice.map((one) => {
		const { sides, radius, place, turn } = one;
		const along = way + (chance() - 0.5) * 2 * ASIDE;
		const toss = sides === 2 ? TOSSED : { up: 1, along: 1, tumble: 1 };
		const { least, most } = how.along;
		const share = length > 0 ? 1 - (front - ahead(one)) / length : chance();
		const fast = (least + ((share * 2 + chance()) / 3) * (most - least)) * toss.along;
		const size = radius / unit;
		// It turns the way it goes, as a thrown die does, and a little askew.
		const spin = (fast * how.tumble * toss.tumble) / size;
		const askew = () => (chance() - 0.5) * 2 * AWRY * spin;
		const body = new Body({
			mass: 1,
			material: die,
			shape: shapeOf(sides, plain(size)),
			position: vector([place[0] / unit, place[1] / unit, place[2] / unit]),
			velocity: vector([Math.cos(along) * fast, Math.sin(along) * fast, within(how.up) * toss.up]),
			angularVelocity: vector([
				-Math.sin(along) * spin + askew(),
				Math.cos(along) * spin + askew(),
				askew()
			]),
			linearDamping: 0,
			angularDamping: 0
		});
		// The library takes every solid for the box it fits in, which turns far too heavily.
		const heft = heftOf(sides).map((part) => plain(part * size * size));
		body.inertia.set(heft[0], heft[1], heft[2]);
		body.invInertia.set(1 / heft[0], 1 / heft[1], 1 / heft[2]);
		body.quaternion.set(plain(turn[0]), plain(turn[1]), plain(turn[2]), plain(turn[3]));
		body.quaternion.normalize();
		body.updateInertiaWorld(true);
		world.addBody(body);
		return body;
	});
	const paths = dice.map(() => ({
		...{ places: [] as number[], turns: [] as number[] },
		...{ touched: [] as boolean[], spins: [] as Vector[] }
	}));
	/** Those leaning on another or on a side, or lying on top of one. */
	const cocked = () =>
		bodies.filter(({ position, quaternion: q }, i) => {
			const { sides, radius } = dice[i];
			const { level } = upAt(sides, [q.x, q.y, q.z, q.w]);
			return level < 0.99 || position.z > (restingHeight(sides) * radius) / unit + 0.12;
		});
	/** Those that touched another or a side, which may send them back. */
	const met = new Set<Body>();
	let still = 0;
	let steps = 0;
	for (; steps < LONGEST && still < STILL_FOR; steps++) {
		bodies.forEach(({ position: p, quaternion: q, angularVelocity: w }, i) => {
			paths[i].places.push(p.x * unit, p.y * unit, p.z * unit);
			paths[i].turns.push(q.x, q.y, q.z, q.w);
			paths[i].spins.push([w.x, w.y, w.z]);
			w.scale(KEPT, w);
		});
		const touching = new Set<Body>();
		const fastest = Math.max(...bodies.map(({ velocity }) => velocity.length()));
		const { least, most, from } = GRIP;
		world.frictionGravity!.z = -PULL * Math.max(least, most * Math.min(fastest / from, 1));
		for (let part = 0; part < parts; part++) {
			world.step(STEP / parts);
			for (const { bi, bj } of world.contacts) {
				touching.add(bi).add(bj);
				if (bi !== ground && bj !== ground) met.add(bi).add(bj);
			}
		}
		bodies.forEach((body, i) => paths[i].touched.push(touching.has(body)));
		const moving = bodies.some(
			({ velocity, angularVelocity }) =>
				velocity.length() > STILL_AT || angularVelocity.length() > STILL_AT
		);
		still = moving ? 0 : still + 1;
		if (knocked && still === STILL_FOR - 1)
			for (const { position: p, velocity, angularVelocity } of cocked()) {
				const to = Math.atan2(
					(room.bottom + room.top) / 2 / unit - p.y,
					(room.left + room.right) / 2 / unit - p.x
				);
				const [x, y] = [plain(Math.cos(to)), plain(Math.sin(to))];
				velocity.set(x * 9, y * 9, 16);
				angularVelocity.set(-y * 12, x * 12, 0);
				still = 0;
			}
	}
	return {
		flat: still >= STILL_FOR && !cocked().length,
		steps,
		flights: paths.map(({ places, turns, ...rest }, i) => ({
			...rest,
			met: met.has(bodies[i]),
			places: new Float32Array(places),
			turns: new Float32Array(turns)
		}))
	};
}

const smooth = (share: number): number => {
	const s = Math.min(Math.max(share, 0), 1);
	return s * s * (3 - 2 * s);
};
const turnAt = ({ turns }: Flight, step: number): Turn => [
	turns[step * 4],
	turns[step * 4 + 1],
	turns[step * 4 + 2],
	turns[step * 4 + 3]
];
const placeAt = ({ places }: Flight, step: number): Vector => [
	places[step * 3],
	places[step * 3 + 1],
	places[step * 3 + 2]
];
const STILL: Turn = [0, 0, 0, 1];

/** The longest stretch it was in the air and touched nothing, while it was still fast. */
function inAir({ touched }: Fallen): { from: number; to: number } {
	let best = { from: 0, to: 1 };
	let from = 0;
	touched.forEach((touches, step) => {
		if (!touches) return;
		if (step - from > best.to - best.from) best = { from, to: step };
		from = step + 1;
	});
	return best;
}

/**
 * Brings the side picked to the top: in its longest stretch in the air the die spins evenly to
 * where one of its `turns` on itself takes it, whichever is nearest to the spin it had. Gives how
 * much that changed it, a second, too.
 */
function landed(flight: Fallen, steps: number, { sides, up }: ThrownDie): Flight & { odd: number } {
	const { ups, turns } = solidOf(sides);
	const last = turnAt(flight, steps - 1);
	const side = ups[upAt(sides, last).up];
	const { from, to } = inAir(flight);
	const time = (to - from) / STEPS_A_SECOND;
	const begins = turnAt(flight, from);
	const [bx, by, bz, bw] = begins;
	const had = scaled(flight.spins[from + 1] ?? flight.spins[from], time);
	let best: { extra: Turn; spin: Vector; odd: number } | undefined;
	for (const extra of turns) {
		const onTop = turned(ups[up], extra);
		if (onTop.some((part, at) => Math.abs(part - side[at]) > 1e-3)) continue;
		const ends = after(turnAt(flight, to), extra);
		const [x, y, z, w] = after(ends, [-bx, -by, -bz, bw]);
		const half = Math.hypot(x, y, z);
		const line: Vector = half < 1e-6 ? [0, 0, 1] : [x / half, y / half, z / half];
		const angle = 2 * Math.atan2(half, w);
		// As many whole turns more as leave it nearest to how it spun.
		const more = Math.round((dot(had, line) - angle) / (2 * Math.PI)) * 2 * Math.PI;
		const spin = scaled(line, angle + more);
		const odd = Math.hypot(...plus(spin, had, -1)) / time;
		if (!best || odd < best.odd - 1e-6) best = { extra, spin, odd };
	}
	const { extra, spin, odd } = best!;
	const angle = Math.hypot(...spin);
	const line = angle ? scaled(spin, 1 / angle) : spin;
	// The sums leave it a hair off level.
	const [x, y, z] = turned(side, last);
	const axis = cross([x, y, z], [0, 0, 1]);
	const size = Math.hypot(...axis, 1 + z);
	const level: Turn = [axis[0] / size, axis[1] / size, axis[2] / size, (1 + z) / size];
	const spun = new Float32Array(flight.turns.length);
	for (let step = 0; step < steps; step++) {
		let turn = turnAt(flight, step);
		if (step >= to) turn = after(turn, extra);
		else if (step > from) {
			const half = (angle * (step - from)) / (to - from) / 2;
			const sine = Math.sin(half);
			turn = after([line[0] * sine, line[1] * sine, line[2] * sine, Math.cos(half)], begins);
		}
		const settling = smooth((step - steps * 0.85) / (steps * 0.15));
		spun.set(after(between(STILL, level, settling), turn), step * 4);
	}
	return { places: flight.places, turns: spun, odd };
}

/**
 * Each die up from where it lies and down there again, twice, turning evenly to the side picked.
 * They go up in turns, so that neighbours pass each other at different heights.
 */
function tossed(dice: readonly ThrownDie[], seed: number): Throw {
	const chance = chances(seed);
	const hops = [0.34, 0.17];
	const wait = 0.05;
	const steps = Math.ceil((hops[0] + hops[1] + 3 * wait) * 1.6 * STEPS_A_SECOND);
	const flights = dice.map(({ sides, radius, place: [x, y], turn, up }, i): Flight => {
		const places = new Float32Array(steps * 3);
		const turns = new Float32Array(steps * 4);
		const ends = lyingTurn(sides, up, (chance() - 0.5) * 0.4);
		const angle = chance() * 2 * Math.PI;
		const line: Vector = [Math.cos(angle), Math.sin(angle), 0];
		for (let step = 0; step < steps; step++) {
			const time = Math.max(step / STEPS_A_SECOND / 1.6 - (i % 4) * wait, 0);
			const [hop, at] = time < hops[0] ? [hops[0], time] : [hops[1], time - hops[0]];
			const high = Math.max((PULL / 2) * at * (hop - at), 0);
			places.set([x, y, (restingHeight(sides) + high) * radius], step * 3);
			const share = Math.min(time / (hops[0] + hops[1]), 1);
			const half = 2 * Math.PI * (1 - (1 - share) ** 1.5);
			const sine = Math.sin(half);
			const spin: Turn = [line[0] * sine, line[1] * sine, line[2] * sine, Math.cos(half)];
			turns.set(after(spin, between(turn, ends, smooth(share * 2))), step * 4);
		}
		return { places, turns };
	});
	return { flights, steps };
}

/** How far it came back at most, against the way it set off, in radii. */
function backOf({ places }: Flight, radius: number): number {
	const set = Math.min(15, places.length / 3 - 1) * 3;
	const [x, y] = [places[set] - places[0], places[set + 1] - places[1]];
	const off = Math.hypot(x, y) || 1;
	let furthest = 0;
	let back = 0;
	for (let at = 0; at < places.length; at += 3) {
		const along = ((places[at] - places[0]) * x + (places[at + 1] - places[1]) * y) / off;
		furthest = Math.max(furthest, along);
		back = Math.max(back, furthest - along);
	}
	return back / radius;
}

/** The furthest any two are into each other at any moment, of the smaller one's radius. */
export function worstOverlap(
	{ flights, steps }: Throw,
	dice: readonly ThrownDie[],
	lying: readonly LyingDie[] = [],
	every = 1
): number {
	let worst = 0;
	for (let step = 0; step < steps; step += every) {
		const now = dice.map(({ sides, radius }, i) => ({
			sides,
			radius,
			place: placeAt(flights[i], step),
			turn: turnAt(flights[i], step)
		}));
		now.forEach((one, i) => {
			for (const other of [...now.slice(0, i), ...lying])
				worst = Math.max(worst, overlap(one, other) / Math.min(one.radius, other.radius));
		});
	}
	return worst;
}

/**
 * Rolls these dice from where they lie, all together, each with its side up at the end. The ones
 * lying there stay where they are, and are bounced off. In a dice tray they are `flung` across it.
 */
export function throwDice(
	dice: readonly ThrownDie[],
	seed: number,
	{ lying = [], ...where }: { lying?: readonly LyingDie[]; walls?: Walls; flung?: boolean } = {}
): Throw {
	if (dice.reduce((sum, die) => sum + workOf(die), 0) > MOST_THROWN) return tossed(dice, seed);
	const chance = chances(seed);
	const how = howFor(dice.length);
	let best: { thrown: Throw; faults: number } | undefined;
	// Past its tries, only until there is one that will do.
	const enough = (tried: number) => !!best && best.faults < (tried < how.tries ? how.good : FAIR);
	for (let tried = 0; tried < MOST_TRIES && !enough(tried); tried++) {
		const { flat, flights, steps } = fall(
			...([dice, lying, dice[0].radius, where, chance] as const),
			...([how, tried >= how.knocked] as const)
		);
		if (!flat) continue;
		const turned = flights.map((flight, i) => landed(flight, steps, dice[i]));
		const thrown = { steps, flights: turned.map(({ places, turns }) => ({ places, turns })) };
		const odd = turned.reduce((sum, flight) => sum + flight.odd, 0) / turned.length;
		const deep = Math.max(worstOverlap(thrown, dice, lying) - UNSEEN, 0);
		const back = Math.max(
			...flights.map((flight, i) => (flight.met ? 0 : backOf(flight, dice[i].radius) - ROCKS)),
			0
		);
		const faults = deep * 2 + odd * ODD + back;
		if (!best || faults < best.faults) best = { thrown, faults };
	}
	return best ? best.thrown : tossed(dice, seed);
}
