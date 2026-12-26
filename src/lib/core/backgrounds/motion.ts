/**
 * How a device draws a moving background, kept on that device (Trevor, 2026-11-03): 30
 * frames a second unless its owner picks 'screen', once per screen refresh (vsync), twice the
 * work on a 60 Hz screen and up to eight times on a faster one (Trevor, 2026-12-24). Whether it
 * moves at all is the app's Animations setting.
 */
export interface MovingMotion {
	fps: 'screen' | '30';
}
export function parseMovingMotion(raw: unknown): MovingMotion {
	const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	return { fps: value.fps === 'screen' ? 'screen' : '30' };
}
