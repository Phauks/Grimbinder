/**
 * What everyone is told of pieces they can't see (plan M263; Trevor, 2027-01-02: "some games you
 * have no idea of what the other person has, other times you know how many cards or card types or
 * tiles they have, but not the content"). One setting, for the hands at a table and for each of
 * its hidden areas; the room server works out what each device is sent, and sends nothing else.
 */
/** From the least to the most. `kinds` is how many of each, by their backs. */
export const KNOWN = ['nothing', 'count', 'kinds', 'all'] as const;
export type Known = (typeof KNOWN)[number];
/** Of a hidden area, which with `all` would hide nothing. */
export type AreaKnown = Exclude<Known, 'all'>;

/** As when people hold cards at a real table: their backs are in sight. */
export const HANDS_KNOWN: Known = 'kinds';

export const isKnown = (raw: unknown): raw is Known => KNOWN.some((known) => known === raw);
export const isAreaKnown = (raw: unknown): raw is AreaKnown => isKnown(raw) && raw !== 'all';
