import type { Span } from '#lib/core/data/ruleset/deal-counts.ts';

/** How many of a type, in the fewest characters: "2", or "0–1" where the host picks. */
export const spanText = ({ least, most }: Span): string =>
	least === most ? String(least) : `${least}–${most}`;
