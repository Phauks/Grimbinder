import { LOGO_ART } from './logo-art.ts';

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
export function litPath(moon: { x: number }, { phase }: { phase: number }): string {
	const { moonRadius: r, moonsY: y } = LOGO_ART;
	const { waxing, bulge } = lightOn(phase);
	const [top, bottom] = [(y - r).toFixed(2), (y + r).toFixed(2)];
	const outer = waxing ? 1 : 0;
	const inner = waxing === bulge > 0 ? 0 : 1;
	const across = (Math.abs(bulge) * r).toFixed(2);
	return `M${moon.x} ${top}A${r} ${r} 0 0 ${outer} ${moon.x} ${bottom}A${across} ${r} 0 0 ${inner} ${moon.x} ${top}Z`;
}
