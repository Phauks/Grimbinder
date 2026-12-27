/**
 * How a group's channels are laid out under its headings (Trevor, 2026-12-27: "Allow groups to
 * have [subchats] and threads, and allow organizing those into groups"). Channels with no heading
 * come first; the rest are under the headings, in the order the owner put them.
 */
import type { ChatChannel, ChatHeading } from './messages-protocol.ts';

/** One heading with its channels' ids; `heading` is null for those with none, always first. */
export interface LayoutSection {
	heading: number | null;
	channels: string[];
}

/** The layout of a group's `channels`, both lists in the order they are kept in. */
export function layoutOf(
	channels: readonly Pick<ChatChannel, 'id' | 'heading'>[],
	headings: readonly Pick<ChatHeading, 'id'>[]
): LayoutSection[] {
	const known = new Set(headings.map(({ id }) => id));
	const under = (heading: number | null) =>
		channels
			.filter(
				(one) =>
					(one.heading !== undefined && known.has(one.heading) ? one.heading : null) === heading
			)
			.map(({ id }) => id);
	return [null, ...known].map((heading) => ({ heading, channels: under(heading) }));
}

/**
 * The layout a device sent, for the channels and headings there are now: what it names that is
 * gone is left out, and what it doesn't name (added on another device meanwhile) goes last.
 * Undefined when it isn't a layout.
 */
export function readLayout(
	sent: unknown,
	channels: readonly string[],
	headings: readonly number[]
): LayoutSection[] | undefined {
	if (!Array.isArray(sent) || sent.length > headings.length * 2 + 20) return undefined;
	const left = new Set(channels);
	const none: LayoutSection = { heading: null, channels: [] };
	const sections = [none];
	for (const one of sent as unknown[]) {
		if (typeof one !== 'object' || one === null) return undefined;
		const { heading, channels: ids } = one as Record<string, unknown>;
		if (!Array.isArray(ids)) return undefined;
		const taken = ids.filter((id: unknown): id is string => left.delete(id as string));
		const known = headings.find((id) => id === heading);
		if (known === undefined || sections.some((section) => section.heading === known))
			none.channels.push(...taken);
		else sections.push({ heading: known, channels: taken });
	}
	none.channels.push(...left);
	for (const heading of headings) {
		if (!sections.some((section) => section.heading === heading))
			sections.push({ heading, channels: [] });
	}
	return sections;
}

/** `layout` with a channel one place up (-1) or down (1), into the next heading at an end. */
export function moveChannel(
	layout: readonly LayoutSection[],
	id: string,
	by: -1 | 1
): LayoutSection[] {
	const next = layout.map((section) => ({ ...section, channels: [...section.channels] }));
	const at = next.findIndex((section) => section.channels.includes(id));
	if (at < 0) return next;
	const from = next[at].channels;
	const place = from.indexOf(id);
	if (from[place + by] !== undefined) {
		[from[place], from[place + by]] = [from[place + by], from[place]];
		return next;
	}
	const beside = next[at + by];
	if (!beside) return next;
	from.splice(place, 1);
	if (by === 1) beside.channels.unshift(id);
	else beside.channels.push(id);
	return next;
}

/** `layout` with a heading, and the channels under it, one place up (-1) or down (1). */
export function moveHeading(
	layout: readonly LayoutSection[],
	heading: number,
	by: -1 | 1
): LayoutSection[] {
	const next = [...layout];
	const at = next.findIndex((section) => section.heading === heading);
	// The channels with no heading stay first.
	if (at < 1 || at + by < 1 || at + by >= next.length) return next;
	[next[at], next[at + by]] = [next[at + by], next[at]];
	return next;
}

/** Whether `move` would change anything: its button is off when not. */
export const sameLayout = (a: readonly LayoutSection[], b: readonly LayoutSection[]): boolean =>
	JSON.stringify(a) === JSON.stringify(b);
