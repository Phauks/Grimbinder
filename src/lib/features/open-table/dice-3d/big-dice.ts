/**
 * The close-up of a Big roll, drawn over the whole of the table: dice square to whoever looks, each
 * in its own place (core/open-table/dice-3d/big-roll.ts). Everything is in CSS pixels from the
 * middle of the view.
 */
import {
	AdditiveBlending,
	AmbientLight,
	type BufferGeometry,
	DirectionalLight,
	InstancedMesh,
	type Material,
	MathUtils,
	Mesh,
	MeshBasicMaterial,
	Object3D,
	PerspectiveCamera,
	PlaneGeometry,
	Quaternion,
	Scene,
	type Texture,
	Vector3
} from 'three';
import { BIG_MS, bigPlaces, bigTurn, SWELL } from '#lib/core/open-table/dice-3d/big-roll.ts';
import { chances } from '#lib/core/open-table/dice-3d/throw.ts';
import { radiusOf } from '#lib/core/open-table/dice-3d/table-throw.ts';
import type { DieSides } from '#lib/core/open-table/live-parts.ts';
import type { Size } from '#lib/core/open-table/pieces.ts';

/** How much the camera sees, in degrees. */
const SEES = 24;
/** What is left of the table to see behind them. */
const VEIL = 0.84;
/** Gold that flies off each die as it stops, for how long, and the most of it there is at once. */
const SPARKS = { each: 18, ms: 620, most: 360 };
const SWELL_MS = 420;

export interface BigDie {
	id: string;
	sides: DieSides;
	up: number;
	rolls: number;
	geometry: BufferGeometry;
	material: Material | Material[];
}

interface Placed {
	mesh: Mesh;
	die: BigDie;
	/** Turned to the camera, which sees a die away from the middle a little from the side. */
	facing: Quaternion;
	size: number;
	spin?: { from: number; seed: number };
}

export class BigDice {
	readonly #scene = new Scene();
	readonly #camera = new PerspectiveCamera(SEES, 1, 1, 10);
	readonly #veil = new Mesh(
		new PlaneGeometry(1, 1),
		new MeshBasicMaterial({ color: '#160b08', transparent: true, depthWrite: false })
	);
	readonly #sparks = new InstancedMesh(
		new PlaneGeometry(1, 1),
		new MeshBasicMaterial({
			color: '#ffc44d',
			transparent: true,
			blending: AdditiveBlending,
			depthWrite: false
		}),
		SPARKS.most
	);
	#room: Size = { width: 0, height: 0 };
	#placed: Placed[] = [];
	/** It stays until it is put away, rather than going once its roll was read. */
	#stays = false;
	#came = 0;
	#spun = 0;
	#leaving = 0;

	constructor(shine: Texture | null) {
		this.#scene.environment = shine;
		const light = new DirectionalLight('#fff2dc', 1.7);
		light.position.set(-0.3, 0.42, 1.1);
		this.#sparks.frustumCulled = false;
		this.#sparks.count = 0;
		this.#scene.add(new AmbientLight('#fff', 0.12), light, this.#veil, this.#sparks);
	}

	look(room: Size): void {
		const away = room.height / 2 / Math.tan((SEES / 360) * Math.PI);
		this.#room = room;
		this.#camera.aspect = room.width / room.height;
		this.#camera.position.set(0, 0, away);
		this.#camera.near = away / 20;
		this.#camera.far = away * 3;
		this.#camera.updateProjectionMatrix();
		this.#veil.position.z = -away;
		this.#veil.scale.set(room.width * 2.2, room.height * 2.2, 1);
		this.#arrange();
	}

	get open(): boolean {
		return this.#placed.length > 0;
	}
	has(id: string): boolean {
		return this.#placed.some(({ die }) => die.id === id);
	}

	/** Brings these up, square and still, where there were none or others. */
	line(dice: readonly BigDie[], stays: boolean, now: number): void {
		if (!this.open) this.#came = now;
		for (const { mesh } of this.#placed) this.#scene.remove(mesh);
		this.#placed = dice.map((die) => {
			const mesh = new Mesh(die.geometry, die.material);
			this.#scene.add(mesh);
			return { mesh, die, facing: new Quaternion(), size: 1 };
		});
		this.#stays = stays;
		this.#spun = this.#leaving = 0;
		this.#arrange();
	}

	/** What they are and show now; those in `spun` get there by spinning, if there is a `time`. */
	tell(dice: readonly BigDie[], spun: ReadonlySet<string>, time: number | undefined): void {
		const now = new Map(dice.map((die) => [die.id, die]));
		for (const placed of this.#placed) {
			const die = now.get(placed.die.id);
			if (!die) continue;
			const from = placed.die.up;
			placed.die = die;
			placed.mesh.geometry = die.geometry;
			placed.mesh.material = die.material;
			if (!spun.size) continue;
			const seed = [...die.id].reduce((sum, c) => sum * 31 + c.charCodeAt(0), die.rolls) | 0;
			placed.spin = spun.has(die.id) && time ? { from, seed } : undefined;
		}
		if (spun.size && time) this.#spun = Math.max(time, this.#came + BIG_MS.come + 120);
	}

	/** Lets the table be seen again. */
	away(now: number): void {
		if (this.open && !this.#leaving) this.#leaving = now;
	}

	/** Sets everything to where it is now, and tells whether it is spinning or moves at all. */
	step(now: number): { spinning: boolean; moving: boolean } {
		if (!this.open) return { spinning: false, moving: false };
		const since = this.#spun ? now - this.#spun : -1;
		const over = this.#spun > 0 && since > BIG_MS.spin + BIG_MS.read;
		if (over && !this.#stays) this.away(now);
		const gone = this.#leaving ? (now - this.#leaving) / BIG_MS.go : 0;
		if (gone >= 1) {
			for (const { mesh } of this.#placed) this.#scene.remove(mesh);
			this.#placed = [];
			this.#leaving = this.#spun = 0;
			return { spinning: false, moving: false };
		}
		const here = MathUtils.smoothstep((now - this.#came) / BIG_MS.come, 0, 1) * (1 - gone);
		this.#veil.material.opacity = VEIL * here;
		const stopped = this.#spun ? since - BIG_MS.spin : -1;
		for (const { mesh, die, facing, size, spin } of this.#placed) {
			const { sides, up } = die;
			const share = spin ? MathUtils.clamp(since / BIG_MS.spin, 0, 1) : 1;
			const turn = bigTurn({ sides, from: spin?.from ?? up, to: up, seed: spin?.seed ?? 0 }, share);
			mesh.quaternion.set(...turn).premultiply(facing);
			const swell =
				spin && stopped > 0 && stopped < SWELL_MS
					? Math.sin((stopped / SWELL_MS) * Math.PI) * SWELL
					: 0;
			mesh.scale.setScalar(Math.max(size * here * (1 + swell), 1e-3));
		}
		this.#spark(stopped);
		const spinning = this.#spun > 0 && stopped < 0;
		const settling = stopped < SPARKS.ms || !this.#stays;
		return {
			spinning,
			moving: here < 1 || !!this.#leaving || (this.#spun > 0 && settling)
		};
	}

	get scene(): Scene {
		return this.#scene;
	}
	get camera(): PerspectiveCamera {
		return this.#camera;
	}

	dispose(): void {
		this.#veil.geometry.dispose();
		this.#veil.material.dispose();
		this.#sparks.geometry.dispose();
		this.#sparks.material.dispose();
		this.#sparks.dispose();
	}

	#arrange(): void {
		const { width, height } = this.#room;
		if (!this.open || !width || !height) return;
		const sides = this.#placed.map(({ die }) => die.sides);
		const { places, width: wide } = bigPlaces(sides, this.#room);
		const up = new Vector3(0, 0, 1);
		this.#placed.forEach((placed, i) => {
			const { mesh, facing } = placed;
			mesh.position.set(places[i].x - width / 2, height / 2 - places[i].y, 0);
			facing.setFromUnitVectors(up, this.#camera.position.clone().sub(mesh.position).normalize());
			placed.size = radiusOf({ sides: sides[i], width: wide });
		});
	}

	/** Gold threads out from behind each die that has just stopped. */
	#spark(since: number): void {
		const share = since / SPARKS.ms;
		const stopped = this.#placed.filter(({ spin }) => spin);
		const each = Math.min(SPARKS.each, Math.floor(SPARKS.most / Math.max(stopped.length, 1)));
		this.#sparks.count = share > 0 && share < 1 ? each * stopped.length : 0;
		if (!this.#sparks.count) return;
		const out = 1 - (1 - share) ** 3;
		const thread = new Object3D();
		stopped.forEach(({ mesh, size, spin }, at) => {
			const chance = chances(spin!.seed);
			for (let i = 0; i < each; i++) {
				const angle = ((i + chance() * 0.8) / each) * 2 * Math.PI + out * (chance() - 0.5);
				const far = size * (0.7 + out * (0.35 + chance() * 0.5));
				thread.position.set(Math.cos(angle) * far, Math.sin(angle) * far, -size * 0.3);
				thread.position.add(mesh.position);
				thread.rotation.z = angle + (chance() - 0.5) * 0.9;
				const long = size * (0.16 + chance() * 0.3) * (1 - share);
				thread.scale.set(long, size * 0.022 * (1 - share * 0.6), 1);
				thread.updateMatrix();
				this.#sparks.setMatrixAt(at * each + i, thread.matrix);
			}
		});
		this.#sparks.instanceMatrix.needsUpdate = true;
	}
}
