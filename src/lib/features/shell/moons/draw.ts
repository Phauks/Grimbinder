import { LOGO_ART } from '../logo-art.ts';
import type { MoonEase, MoonMove, MoonPose } from './moves.ts';

/** Turns a move into shapes: how each moon stands at a time, and how that is drawn. */

type Pose = Required<MoonPose>;
export type Moon = (typeof LOGO_ART.moons)[number];

const EASES: Record<MoonEase, (part: number) => number> = {
	steady: (part) => part,
	smooth: (part) => part * part * (3 - 2 * part),
	settle: (part) => 1 + 2.2 * (part - 1) ** 3 + 1.2 * (part - 1) ** 2
};

const whole = ({ sunk = 0, full = 0, turn = 0 }: MoonPose): Pose => ({ sunk, full, turn });

/** How the moons stand between moves: full at night, the logo's crescents otherwise. */
export const standing = (night: boolean): Pose => whole({ full: night ? 1 : 0 });

/** How long a move takes, both moons done. */
export const lengthOf = (move: MoonMove): number =>
	move.ms + move.stagger * (LOGO_ART.moons.length - 1);

/** How moon `index` stands `ms` into the move. */
export function poseAt(move: MoonMove, ms: number, index: number): Pose {
	const at = Math.min(1, Math.max(0, (ms - index * move.stagger) / move.ms));
	const next = move.frames.findIndex((frame) => frame.at >= at);
	const to = move.frames[next] ?? move.frames[0];
	const from = move.frames[next - 1] ?? to;
	const span = to.at - from.at;
	const part = span > 0 ? EASES[to.ease ?? 'smooth']((at - from.at) / span) : 1;
	const [a, b] = [whole(from), whole(to)];
	const between = (key: keyof Pose) => a[key] + (b[key] - a[key]) * part;
	return { sunk: between('sunk'), full: between('full'), turn: between('turn') };
}

/** How far the shadow's middle is from the moon's: over it for the crescent, clear of it when full. */
export const shadowOffset = ({ full }: Pose): number => {
	const { moonRadius, shadowRadius, shadowOffset: crescent } = LOGO_ART;
	return crescent + full * (moonRadius + shadowRadius - crescent);
};

/** The lit part of a moon: its disc less the shadow. */
export function litPath(moon: Moon, pose: Pose): string {
	const { moonRadius: r, shadowRadius: s, moonsY: y } = LOGO_ART;
	const offset = shadowOffset(pose);
	if (offset >= r + s - 0.01)
		return `M${moon.x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
	// Where the shadow's edge crosses the moon's.
	const across = (offset * offset + r * r - s * s) / (2 * offset);
	const up = Math.sqrt(r * r - across * across);
	const x = (moon.x + moon.shadow * across).toFixed(2);
	const [top, bottom] = [(y - up).toFixed(2), (y + up).toFixed(2)];
	const way = moon.shadow === 1 ? 0 : 1;
	return `M${x} ${top}A${r} ${r} 0 1 ${way} ${x} ${bottom}A${s} ${s} 0 0 ${1 - way} ${x} ${top}Z`;
}

/** Where a moon is and how it has swung, as a CSS transform in the logo's own units. */
export function moonTransform(moon: Moon, { sunk, turn }: Pose): string {
	if (!sunk && !turn) return 'none';
	const { moonsY: y, moonSink } = LOGO_ART;
	const down = `translateY(${(sunk * moonSink).toFixed(2)}px)`;
	if (!turn) return down;
	const angle = (turn * Math.PI) / 180;
	const scale = `${Math.cos(angle).toFixed(4)}, ${(1 + 0.09 * Math.sin(angle)).toFixed(4)}`;
	const hinge = `${moon.hinge}px, ${y}px`;
	return `${down} translate(${hinge}) scale(${scale}) translate(${-moon.hinge}px, ${-y}px)`;
}
