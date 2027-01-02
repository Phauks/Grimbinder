import { LOGO_ART } from '#lib/core/logo/logo-art.ts';
import { MOON_PHASES, type MoonEase, type MoonMove } from './moves.ts';

/** Turns a move into how each moon stands at a time; its lit part is drawn by core/logo/moon-light.ts. */

/** How a moon stands: `phase` counts months from new moon, past 1 or under 0 as months pass. */
export interface Pose {
	sunk: number;
	turn: number;
	phase: number;
}
export type Moon = (typeof LOGO_ART.moons)[number];

const EASES: Record<MoonEase, (part: number) => number> = {
	steady: (part) => part,
	smooth: (part) => part * part * (3 - 2 * part),
	settle: (part) => 1 + 2.2 * (part - 1) ** 3 + 1.2 * (part - 1) ** 2
};

/** How a moon stands between moves: full at night, the logo's crescent otherwise. */
export const standing = (night: boolean, moon: Moon): Pose => ({
	sunk: 0,
	turn: 0,
	phase: night ? MOON_PHASES.full : moon.phase
});

/** How long a move takes, both moons done. */
export const lengthOf = (move: MoonMove): number =>
	move.ms + move.stagger * (LOGO_ART.moons.length - 1);

/** A move's frames as the left moon goes through them, the short way round to each phase. */
function leftPoses({ frames }: MoonMove, rest: number = LOGO_ART.moons[0].phase): Pose[] {
	let phase = 0;
	return frames.map((frame, index) => {
		const named = frame.phase ? MOON_PHASES[frame.phase] : rest;
		phase = index === 0 ? named : named + Math.round(phase - named) + (frame.months ?? 0);
		return { sunk: frame.sunk ?? 0, turn: frame.turn ?? 0, phase };
	});
}

/**
 * How moon `index` stands `ms` into the move, the right one as the left one's mirror image. A frame
 * that names no phase is the logo's crescent, or `rest` where the moons stand otherwise.
 */
export function poseAt(move: MoonMove, ms: number, index: number, rest?: number): Pose {
	const poses = leftPoses(move, rest);
	const at = Math.min(1, Math.max(0, (ms - index * move.stagger) / move.ms));
	const next = Math.max(
		1,
		move.frames.findIndex((frame) => frame.at >= at)
	);
	const [from, to] = [move.frames[next - 1], move.frames[next]];
	const part = EASES[to.ease ?? 'smooth']((at - from.at) / (to.at - from.at));
	const [a, b] = [poses[next - 1], poses[next]];
	const between = (key: keyof Pose) => a[key] + (b[key] - a[key]) * part;
	const phase = between('phase');
	return {
		sunk: between('sunk'),
		turn: between('turn'),
		phase: index === 0 ? phase : 1 - phase
	};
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
