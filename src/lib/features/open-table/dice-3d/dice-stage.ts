/**
 * The dice of the open table in three dimensions, seen from straight above it and drawn over it:
 * lying where they are, or thrown there when they are rolled (core/open-table/dice-3d/throw.ts).
 * Everything is in the table's own units, so looking elsewhere only moves the camera.
 */
import {
	AmbientLight,
	Color,
	ColorManagement,
	DirectionalLight,
	DoubleSide,
	MathUtils,
	Euler,
	Mesh,
	MeshBasicMaterial,
	NeutralToneMapping,
	PCFShadowMap,
	PerspectiveCamera,
	PlaneGeometry,
	PMREMGenerator,
	Quaternion,
	Scene,
	ShadowMaterial,
	SphereGeometry,
	Vector3,
	WebGLRenderer
} from 'three';
import { ROLL_MS, type DieSides } from '#lib/core/open-table/live-parts.ts';
import type { Turn } from '#lib/core/open-table/dice-3d/solids.ts';
import {
	endOf,
	lieOf,
	radiusOf,
	type DieFlight,
	type TableDie,
	type ThrowAsk
} from '#lib/core/open-table/dice-3d/table-throw.ts';
import type { Size } from '#lib/core/open-table/pieces.ts';
import { STEPS_A_SECOND, type LyingDie } from '#lib/core/open-table/dice-3d/throw.ts';
import { BigDice, type BigDie } from './big-dice.ts';
import { dieSolid, type DieSolid } from './die-solid.ts';
import { paintDie, type DicePhotos, type DiePaint, type DieStyle } from './die-paint.ts';

export interface StageDie extends TableDie {
	style: DieStyle;
	/** In someone's hand, so it is where they have it at once. */
	held?: boolean;
}

/** Where dice came to lie after a roll, by their id. */
export type Landed = ReadonlyMap<string, { x: number; y: number }>;

/** What of the table is seen: its room and where its corner is there, in CSS pixels, and pixels a unit. */
export interface StageView {
	width: number;
	height: number;
	left: number;
	top: number;
	scale: number;
	/** All of the table, in its own units. */
	table: Size;
}

/** How much the camera sees, in degrees: little, so that dice at the edge hardly lean. */
const SEES = 24;

interface Shown {
	mesh: Mesh;
	die: StageDie;
	/** Its throw is being worked out, and it is shaken meanwhile, from how it lies. */
	waits?: { began: number; turn: Quaternion };
	/** On its way, when it was let go and where the table had it then. */
	flight?: DieFlight & { began: number; x: number; y: number };
	/** Being put somewhere else, lifted this high over the dice in its way. */
	glide?: { from: Vector3; turned: Quaternion; lift: number; began: number };
	/** How it came to lie after the roll it was shown in, and whether the table has it there yet. */
	landed?: { turn: Turn; x: number; y: number; told: boolean };
}

/**
 * The most time that passes between two pictures. When a busy device draws the next one late, dice
 * go on from where they were seen last, never to the end at once. One that draws them all late
 * gets longer steps, so that a roll doesn't take many times as long there.
 */
const LONGEST_MS = { once: 50, always: 200 } as const;
/** How far dice are tilted while they are shaken, in radians. */
const SHAKE = 0.14;
/** How long dice take to be put in order. */
const GLIDE_MS = 520;

/**
 * What the dice shine with: a dim room with a few soft lamps above, none straight over the table,
 * where a flat top would show it as one white sheet, and none low, where the sides would.
 */
function room(): Scene {
	const scene = new Scene();
	const glow = (colour: string, strength: number) =>
		new MeshBasicMaterial({ color: new Color(colour).multiplyScalar(strength), side: DoubleSide });
	scene.add(new Mesh(new SphereGeometry(10, 24, 12), glow('#8f8378', 0.55)));
	const lamp = (x: number, y: number, z: number, size: number, strength: number) => {
		const mesh = new Mesh(new PlaneGeometry(size, size), glow('#fff3e0', strength));
		mesh.position.set(x, y, z);
		mesh.lookAt(0, 0, 0);
		scene.add(mesh);
	};
	lamp(-5, 4, 5.5, 4, 7);
	lamp(5.5, 2, 5, 3, 4);
	lamp(0, -6, 5, 3, 3);
	return scene;
}

const picture = ({ geometry, material }: Mesh) => ({ geometry, material });

/** A moving background turns colour management off for the whole of three.js; dice need it. */
function inTrueColour<T>(draw: () => T): T {
	const before = ColorManagement.enabled;
	ColorManagement.enabled = true;
	try {
		return draw();
	} finally {
		ColorManagement.enabled = before;
	}
}

export class DiceStage {
	readonly #photos: DicePhotos;
	/** Told when dice start to roll, and when the last one lies still. */
	readonly #onrolling: (rolling: boolean, landed: Landed) => void;
	readonly #renderer: WebGLRenderer;
	readonly #scene = new Scene();
	readonly #camera = new PerspectiveCamera(SEES, 1, 1, 10);
	readonly #sun: DirectionalLight;
	readonly #table = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ opacity: 0.38 }));
	readonly #shown = new Map<string, Shown>();
	readonly #solids = new Map<DieSides, DieSolid>();
	readonly #paints = new Map<string, DiePaint>();
	readonly #big: BigDice;
	/** The dice this person has up close, until they put them away. */
	#lined: readonly string[] = [];
	/** What each showed before, by its id. */
	readonly #ups = new Map<string, number>();
	#size = { width: 0, height: 0 };
	#frame = 0;
	#rolling = false;
	/** The time of the picture last drawn, which stands still while nothing moves. */
	#clock = 1;
	#drawn = 0;
	/** How long the last picture took to come after the one before, while something moves. */
	#took = 0;
	#moved = false;
	/** The dice on the table are where their shadows were last drawn. */
	#shaded = false;
	#throwing: (ask: ThrowAsk) => Promise<DieFlight[]>;

	constructor(
		canvas: HTMLCanvasElement,
		photos: DicePhotos,
		onrolling: (rolling: boolean, landed: Landed) => void,
		/** Works out a throw, beside the page where it can (throw-aside.ts). */
		throwing: (ask: ThrowAsk) => Promise<DieFlight[]>
	) {
		this.#throwing = throwing;
		this.#photos = photos;
		this.#onrolling = onrolling;
		this.#renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
		this.#renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
		this.#renderer.toneMapping = NeutralToneMapping;
		this.#renderer.shadowMap.enabled = true;
		this.#renderer.shadowMap.type = PCFShadowMap;
		this.#renderer.shadowMap.autoUpdate = false;
		this.#sun = inTrueColour(() => {
			const light = new PMREMGenerator(this.#renderer);
			this.#scene.environment = light.fromScene(room(), 0.05).texture;
			light.dispose();
			this.#scene.add(new AmbientLight('#fff', 0.12));
			return new DirectionalLight('#fff2dc', 1.7);
		});
		this.#sun.castShadow = true;
		this.#sun.shadow.mapSize.set(2048, 2048);
		this.#sun.shadow.radius = 6;
		this.#sun.shadow.bias = -0.0004;
		this.#table.receiveShadow = true;
		this.#scene.add(this.#sun, this.#sun.target, this.#table);
		this.#big = inTrueColour(() => new BigDice(this.#scene.environment));
		this.#renderer.autoClear = false;
	}

	look({ width, height, left, top, scale, table }: StageView): void {
		this.#size = table;
		if (!width || !height) return;
		this.#renderer.setSize(width, height, false);
		const [x, y] = [(width / 2 - left) / scale, -(height / 2 - top) / scale];
		const away = height / scale / 2 / Math.tan((SEES / 360) * Math.PI);
		this.#camera.aspect = width / height;
		this.#camera.position.set(x, y, away);
		this.#camera.near = away / 20;
		this.#camera.far = away * 1.5;
		this.#camera.updateProjectionMatrix();
		// The light comes with the camera, so shadows are as sharp however near it is.
		const reach = Math.max(width, height) / scale;
		this.#sun.position.set(x - reach * 0.3, y + reach * 0.42, reach * 1.1);
		this.#sun.target.position.set(x, y, 0);
		const shade = this.#sun.shadow.camera;
		[shade.left, shade.right] = [-reach * 0.62, reach * 0.62];
		[shade.bottom, shade.top] = [shade.left, shade.right];
		[shade.near, shade.far] = [reach * 0.1, reach * 2.4];
		shade.updateProjectionMatrix();
		this.#table.position.set(x, y, 0);
		this.#table.scale.set((width / scale) * 1.5, (height / scale) * 1.5, 1);
		this.#shaded = false;
		this.#big.look({ width, height });
		this.#redraw();
	}

	/**
	 * These are the dice there are now; those rolled since are thrown, when `moves`, or spin up
	 * close after a Big roll. Those `lined` up are up close until they no longer are.
	 */
	show(dice: readonly StageDie[], moves: boolean, lined: readonly string[] = []): void {
		const ids = new Set(dice.map(({ id }) => id));
		for (const [id, { mesh }] of this.#shown)
			if (!ids.has(id)) {
				this.#scene.remove(mesh);
				this.#shown.delete(id);
			}
		const thrown: Shown[] = [];
		const put: Shown[] = [];
		const spun = new Set<string>();
		for (const die of dice) {
			const before = this.#shown.get(die.id);
			const shown = before ?? { mesh: new Mesh(), die };
			if (!before) {
				shown.mesh.castShadow = shown.mesh.receiveShadow = true;
				this.#scene.add(shown.mesh);
				this.#shown.set(die.id, shown);
			}
			const was = shown.die;
			this.#dress(shown, die);
			const moved = die.x !== was.x || die.y !== was.y || die.turn !== was.turn;
			const turned = die.up !== was.up || die.rolls !== was.rolls;
			const again = !!before && die.rolls > was.rolls;
			if (again && die.big) spun.add(die.id);
			if (again && moves && !die.big) thrown.push(shown);
			// One in the air lands first, and then goes where it was moved to.
			else if ((shown.flight || shown.waits) && moves && !turned && !die.held) continue;
			else {
				if (turned) shown.landed = undefined;
				else if (moved && shown.landed) shown.landed.told = true;
				if (moved && !turned && moves && !die.held && this.#away(shown)) put.push(shown);
				else if (moved || turned || !shown.glide) this.#lay(shown);
			}
		}
		if (put.length) this.#put(put);
		if (thrown.length) this.#throw(thrown);
		this.#closeUp(
			lined.filter((id) => ids.has(id)),
			spun,
			moves
		);
		this.#forgetPaints();
		this.#shaded = false;
		this.#redraw();
	}

	/** Brings dice up close, or lets them go back. */
	#closeUp(lined: readonly string[], spun: ReadonlySet<string>, moves: boolean): void {
		const big = this.#big;
		const now = ({ die, mesh }: Shown): BigDie => ({ ...die, ...picture(mesh) });
		const these = (ids: Iterable<string>) => [...ids].map((id) => now(this.#shown.get(id)!));
		const same =
			lined.length === this.#lined.length && lined.every((id, i) => id === this.#lined[i]);
		if (!same && lined.length) big.line(these(lined), true, this.#clock);
		else if (!same) big.away(this.#clock);
		// Somebody else's roll comes up by itself, unless this person is at one of their own.
		else if (spun.size && moves && !lined.length) {
			const before = these(spun).map((die) => ({ ...die, up: this.#ups.get(die.id) ?? die.up }));
			big.line(before, false, this.#clock);
		}
		this.#lined = lined;
		big.tell(these(this.#shown.keys()), spun, moves ? this.#clock : undefined);
		for (const [id, { die }] of this.#shown) this.#ups.set(id, die.up);
	}

	/** Puts somebody else's Big roll away, for whoever goes on at the table. */
	letGo(): void {
		if (this.#lined.length || !this.#big.open) return;
		this.#big.away(this.#clock);
		this.#redraw();
	}

	/** What is seen now, as a `data:` address. */
	picture(): string {
		cancelAnimationFrame(this.#frame);
		this.#draw();
		return this.#renderer.domElement.toDataURL('image/webp');
	}

	dispose(): void {
		cancelAnimationFrame(this.#frame);
		for (const { geometry } of this.#solids.values()) geometry.dispose();
		for (const paint of this.#paints.values()) paint.dispose();
		this.#big.dispose();
		this.#scene.environment?.dispose();
		this.#renderer.dispose();
	}

	/** Its shape, what it is made of and its size. */
	#dress(shown: Shown, die: StageDie): void {
		const look = `${die.sides} ${die.style.key}`;
		let solid = this.#solids.get(die.sides);
		if (!solid) this.#solids.set(die.sides, (solid = dieSolid(die.sides)));
		let paint = this.#paints.get(look);
		if (!paint) {
			const { sides, style } = die;
			paint = inTrueColour(() => paintDie(solid, sides, style, this.#photos));
			this.#paints.set(look, paint);
		}
		shown.die = die;
		shown.mesh.geometry = solid.geometry;
		shown.mesh.material = paint.material;
		shown.mesh.scale.setScalar(radiusOf(die));
	}

	/** Lets go of what no die is made of any more. */
	#forgetPaints(): void {
		const used = new Set([...this.#shown.values()].map(({ mesh }) => mesh.material));
		for (const [look, paint] of this.#paints)
			if (!used.has(paint.material)) {
				paint.dispose();
				this.#paints.delete(look);
			}
	}

	#lay(shown: Shown): void {
		const { mesh, die, landed } = shown;
		shown.flight = shown.glide = shown.waits = undefined;
		// It stays where it came to lie until the table says where that is.
		const { place, turn } = lieOf(
			landed && !landed.told ? { ...die, x: landed.x, y: landed.y } : die
		);
		mesh.position.set(...place);
		mesh.quaternion.set(...(landed?.turn ?? turn));
	}

	/** It is seen somewhere else than where it is now. */
	#away({ mesh, die }: Shown): boolean {
		return Math.hypot(die.x - mesh.position.x, -die.y - mesh.position.y) > die.width * 0.03;
	}

	/** Moves them all at once, each lifted just high enough to pass over the ones in its way. */
	#put(moved: readonly Shown[]): void {
		const began = this.#clock;
		const ways = moved.map((shown) => {
			const from = shown.mesh.position.clone();
			const turned = shown.mesh.quaternion.clone();
			shown.landed = undefined;
			this.#lay(shown);
			return { shown, from, turned, to: shown.mesh.position.clone(), layer: 0 };
		});
		const meet = (a: (typeof ways)[number], b: (typeof ways)[number]) => {
			const start = a.from.clone().sub(b.from).setZ(0);
			const way = a.to.clone().sub(b.to).setZ(0).sub(start);
			const nearest = Math.min(Math.max(-start.dot(way) / (way.lengthSq() || 1), 0), 1);
			const room = (a.shown.die.width + b.shown.die.width) * 0.7;
			return start.addScaledVector(way, nearest).length() < room;
		};
		const highest = Math.max(...moved.map(({ die }) => die.width)) * 1.45;
		ways.forEach((way, i) => {
			const inWay = ways.slice(0, i).filter((other) => meet(way, other));
			while (inWay.some(({ layer }) => layer === way.layer)) way.layer++;
			const { shown, from, turned, layer } = way;
			shown.glide = { from, turned, lift: layer * highest, began };
			shown.mesh.position.copy(from);
			shown.mesh.quaternion.copy(turned);
		});
	}

	/** Up, across and down. */
	#glide(shown: Shown, now: number): boolean {
		const { glide, mesh } = shown;
		if (!glide) return false;
		const share = Math.max((now - glide.began) / GLIDE_MS, 0);
		this.#lay(shown);
		if (share >= 1) return false;
		const over = MathUtils.smoothstep(share, 0.25, 0.75);
		const up = MathUtils.smoothstep(share, 0, 0.25) - MathUtils.smoothstep(share, 0.75, 1);
		mesh.position.lerpVectors(glide.from, mesh.position, over);
		mesh.position.z += glide.lift * up;
		mesh.quaternion.slerpQuaternions(glide.turned, mesh.quaternion, over);
		shown.glide = glide;
		return true;
	}

	/** They lie as they did until their throw is worked out, and set off in the next picture. */
	#throw(thrown: readonly Shown[]): void {
		const shown = [...this.#shown.values()];
		const lies = new Map(
			shown.map(({ die, mesh: { position: p, quaternion: q } }): [string, LyingDie] => [
				die.id,
				{
					sides: die.sides,
					radius: radiusOf(die),
					place: [p.x, p.y, p.z],
					turn: [q.x, q.y, q.z, q.w]
				}
			])
		);
		for (const one of thrown) one.waits = { began: this.#clock, turn: one.mesh.quaternion.clone() };
		const asked = new Map(thrown.map((one) => [one.die.id, { one, was: one.die }]));
		void this.#throwing({
			thrown: thrown.map(({ die }) => die),
			all: shown.map(({ die }) => die),
			lies,
			table: this.#size
		}).then((flights) => {
			for (const flight of flights) {
				const { one, was } = asked.get(flight.id)!;
				// Taken away, rolled again or set to a side since.
				const { rolls, up } = one.die;
				if (!one.waits || rolls !== was.rolls || up !== was.up) continue;
				one.glide = one.landed = one.waits = undefined;
				one.flight = { ...flight, began: this.#clock, x: was.x, y: was.y };
			}
			this.#redraw();
		});
		this.#redraw();
	}

	/** A little one way and the other, more and more at first. */
	#shake({ began, turn }: { began: number; turn: Quaternion }, mesh: Mesh, now: number): void {
		const since = now - began;
		const far = SHAKE * MathUtils.smoothstep(since, 30, 250);
		const aside = new Euler(Math.sin(since / 17) * far, Math.sin(since / 23) * far, 0);
		mesh.quaternion.setFromEuler(aside).multiply(turn);
	}

	#redraw(): void {
		this.#frame ||= requestAnimationFrame(this.#draw);
	}

	readonly #draw = (): void => {
		this.#frame = 0;
		const at = performance.now();
		const took = at - this.#drawn;
		const { once, always } = LONGEST_MS;
		this.#clock += Math.min(took, Math.max(once, Math.min(this.#took, always)));
		this.#drawn = at;
		const now = this.#clock;
		let rolling = false;
		let gliding = false;
		const landed = new Map<string, { x: number; y: number }>();
		const put: Shown[] = [];
		for (const shown of this.#shown.values()) {
			const { flight, mesh } = shown;
			if (!flight) {
				if (shown.waits) {
					rolling = true;
					this.#shake(shown.waits, mesh, now);
				}
				gliding = this.#glide(shown, now) || gliding;
				continue;
			}
			const { steps, places, turns } = flight;
			// As fast as it fell, or a little faster when it would take too long.
			const length = Math.min((steps / STEPS_A_SECOND) * 1000, ROLL_MS);
			const step = Math.floor(((now - flight.began) / length) * steps);
			if (step >= steps - 1) {
				const end = endOf(flight);
				const { x, y } = shown.die;
				const [qx, qy, qz, qw] = turns.slice(-4);
				shown.landed = { ...end, turn: [qx, qy, qz, qw], told: false };
				landed.set(shown.die.id, end);
				this.#lay(shown);
				// Moved on the table while it was in the air.
				if (x === flight.x && y === flight.y) continue;
				shown.landed.told = true;
				if (this.#away(shown)) put.push(shown);
			} else {
				const at = Math.max(step, 0);
				mesh.position.fromArray(places, at * 3);
				mesh.quaternion.fromArray(turns, at * 4);
				rolling = true;
			}
		}
		if (put.length) this.#put(put);
		gliding ||= put.length > 0;
		const stirred = rolling || gliding || landed.size > 0;
		const was = this.#big.open;
		const close = this.#big.step(now);
		rolling ||= close.spinning;
		if (stirred || was !== this.#big.open) this.#shaded = false;
		this.#renderer.shadowMap.needsUpdate = !this.#shaded;
		this.#shaded = true;
		// One up close isn't on the table meanwhile.
		for (const [id, { mesh }] of this.#shown) mesh.visible = !this.#big.has(id);
		inTrueColour(() => {
			this.#renderer.clear();
			this.#renderer.render(this.#scene, this.#camera);
			if (!this.#big.open) return;
			this.#renderer.clearDepth();
			this.#renderer.render(this.#big.scene, this.#big.camera);
		});
		if (landed.size || rolling !== this.#rolling)
			this.#onrolling((this.#rolling = rolling), landed);
		const moves = rolling || gliding || close.moving;
		// The wait for the first picture after standing still says nothing about the device.
		this.#took = moves && this.#moved ? took : 0;
		this.#moved = moves;
		if (moves) this.#redraw();
	};
}
