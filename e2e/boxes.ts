/** A place on the screen, as Playwright's boundingBox gives it. */
export type Box = { x: number; y: number; width: number; height: number };

/** Whether two boxes share any of the screen. */
export const overlaps = (a: Box, b: Box): boolean =>
	a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
