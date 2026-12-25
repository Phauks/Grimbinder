/**
 * Reading a phone held on a forehead (Under Your Hat): whether the player tilts its screen down to
 * the floor, up to the ceiling, or holds it upright, however the phone is turned.
 *
 * A browser gives the phone's turn as beta (about its x axis) and gamma (about its y axis). With
 * both, the way up as the phone feels it is (-cos β sin γ, sin β, cos β cos γ), the last row of
 * the rotation matrix in https://www.w3.org/TR/orientation-event/ (Appendix A). Its last part is
 * how far the screen faces up: 1 flat on its back, 0 upright, -1 face down.
 */

const RADIANS = Math.PI / 180;

export interface Attitude {
	/** How far the screen faces up: 1 to the ceiling, 0 upright, -1 to the floor. */
	facing: number;
	/** How far the phone's right edge is up: 1 on its left side, -1 on its right side. */
	side: number;
}

export function attitude(beta: number, gamma: number): Attitude {
	const b = beta * RADIANS;
	const g = gamma * RADIANS;
	return { facing: Math.cos(b) * Math.cos(g), side: -Math.cos(b) * Math.sin(g) };
}

/** Tilted when the screen is about 40 degrees from upright, held level again within 20. */
const TILTED = Math.sin(40 * RADIANS);
const LEVEL = Math.sin(20 * RADIANS);

/**
 * Tells one tilt from the next: down or up once as the phone tips past `TILTED`, then nothing
 * until it is held level again. A phone lying flat when the turn starts is not a tilt.
 */
export function tiltReader(): (facing: number) => 'down' | 'up' | undefined {
	let level = false;
	return (facing) => {
		if (Math.abs(facing) < LEVEL) level = true;
		if (!level || Math.abs(facing) < TILTED) return undefined;
		level = false;
		return facing < 0 ? 'down' : 'up';
	};
}
