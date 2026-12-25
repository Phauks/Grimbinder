/**
 * The colour a person picked for their own name where people talk: captions, the Transcript,
 * chat and call faces (Trevor, 2026-12-25). Kept in their Profile and sent to the room with
 * their look; none leaves the name as everyone else's. Screens don't draw it raw: each theme
 * keeps it light or dark enough to read (the `name-ink` class).
 */

/** The ready-made choices, apart from the reds and blues the teams use. */
export const NAME_COLOURS = [
	{ id: 'rose', colour: '#ff8fa3' },
	{ id: 'orange', colour: '#ffab6b' },
	{ id: 'yellow', colour: '#f4d35e' },
	{ id: 'green', colour: '#7ddc8b' },
	{ id: 'teal', colour: '#5fd6c4' },
	{ id: 'sky', colour: '#6cc6ff' },
	{ id: 'violet', colour: '#b9a3ff' },
	{ id: 'pink', colour: '#ff9be0' }
] as const;

/** A colour as stored or sent: `#rrggbb`, or none. */
export function parseNameColour(raw: unknown): string | undefined {
	return typeof raw === 'string' && /^#[0-9a-f]{6}$/i.test(raw) ? raw.toLowerCase() : undefined;
}
