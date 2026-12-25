import { LOGO_ART } from '../logo-art.ts';
import { MOON_PHASES, type MoonEase, type MoonMove } from './moves.ts';

/** Turns a move into shapes: how each moon stands at a time, and how that is drawn. */

/** How a moon stands: `phase` counts months from new moon, and goes on past 1 as months pass. */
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

/** A move's frames as one moon goes through them, always forward through the month. */
function posesOf({ frames }: MoonMove, moon: Moon): Pose[] {
	let phase = 0;
	return frames.map((frame, index) => {
		const named = frame.phase ? MOON_PHASES[frame.phase] : moon.phase;
		phase = index === 0 ? named : named + Math.ceil(phase - named - 1e-9) + (frame.months ?? 0);
		return { sunk: frame.sunk ?? 0, turn: frame.turn ?? 0, phase };
	});
}

/** How moon `index` stands `ms` into the move. */
export function poseAt(move: MoonMove, ms: number, index: number): Pose {
	const poses = posesOf(move, LOGO_ART.moons[index]);
	const at = Math.min(1, Math.max(0, (ms - index * move.stagger) / move.ms));
	const next = Math.max(
		1,
		move.frames.findIndex((frame) => frame.at >= at)
	);
	const [from, to] = [move.frames[next - 1], move.frames[next]];
	const part = EASES[to.ease ?? 'smooth']((at - from.at) / (to.at - from.at));
	const [a, b] = [poses[next - 1], poses[next]];
	const between = (key: keyof Pose) => a[key] + (b[key] - a[key]) * part;
	return { sunk: between('sunk'), turn: between('turn'), phase: between('phase') };
}

/**
 * Where the line between light and dark crosses the middle of a moon, and which half is lit.
 * That line is a circle seen at an angle, so half an ellipse, as wide as the cosine of how far
 * round the moon has gone. `bulge` is 1 at new moon (all dark), 0 at the quarters (a straight
 * line) and -1 at full.
 */
export function lightOn(phase: number): { waxing: boolean; bulge: number } {
	const part = phase - Math.floor(phase);
	return { waxing: part < 0.5, bulge: Math.cos(2 * Math.PI * part) };
}

/** The lit part of a moon: the half that faces the sun, less or plus the ellipse's half. */
export function litPath(moon: Moon, { phase }: Pose): string {
	const { moonRadius: r, moonsY: y } = LOGO_ART;
	const { waxing, bulge } = lightOn(phase);
	const [top, bottom] = [(y - r).toFixed(2), (y + r).toFixed(2)];
	const outer = waxing ? 1 : 0;
	const inner = waxing === bulge > 0 ? 0 : 1;
	const across = (Math.abs(bulge) * r).toFixed(2);
	return `M${moon.x} ${top}A${r} ${r} 0 0 ${outer} ${moon.x} ${bottom}A${across} ${r} 0 0 ${inner} ${moon.x} ${top}Z`;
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
