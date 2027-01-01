/**
 * What several Storytellers keep of their game beside its log (plan M237), such as where the
 * seats are drawn, which night steps are ticked and how the day timer stands. Each part is a flat
 * record, and a change says only which entries changed: the room writes them into its own copy and
 * tells every device, the sender included, so all of them hear the same changes in the same order.
 * Two Storytellers changing different entries at once never undo each other, and where both
 * changed the same one the later stands.
 */

/** One part, entry by entry; nothing to say is an empty one. */
export type DeskValue = Readonly<Record<string, unknown>>;

/** Every part, by name. */
export type Desk = Record<string, DeskValue>;

/** The entries that changed; null for one that went. */
export type DeskChange = Readonly<Record<string, unknown>>;

const text = (value: unknown): string | undefined => JSON.stringify(value);

const entries = (...all: DeskValue[]) => [...new Set(all.flatMap((value) => Object.keys(value)))];

/** What changed from `before` to `after`, or undefined for nothing. */
export function deskChange(before: DeskValue, after: DeskValue): DeskChange | undefined {
	const changed = entries(before, after).filter((key) => text(before[key]) !== text(after[key]));
	return changed.length
		? Object.fromEntries(changed.map((key) => [key, after[key] ?? null]))
		: undefined;
}

/** `value` with `change` made. */
export function withDeskChange(value: DeskValue, change: DeskChange): DeskValue {
	return Object.fromEntries(
		Object.entries({ ...value, ...change }).filter(([, entry]) => entry !== null)
	);
}

export const isDeskValue = (value: unknown): value is DeskValue =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

interface Part {
	/** As the room has it, this device's own changes on their way to it included. */
	told: DeskValue;
	/** The entries this device changed that haven't come back from the room, and how often. */
	coming: Map<string, number>;
}

/** One device's copy of the desk, kept in step with the room's. */
export class SharedDesk {
	readonly #parts = new Map<string, Part>();
	readonly #send: (part: string, change: DeskChange) => boolean;

	constructor(send: (part: string, change: DeskChange) => boolean) {
		this.#send = send;
	}

	/** The part as this device last heard or told it. */
	known(part: string): DeskValue {
		return this.#part(part).told;
	}

	/** This device has `part` as `mine` now: the room is told what is new in it. */
	changed(part: string, mine: DeskValue): void {
		const known = this.#part(part);
		const change = deskChange(known.told, mine);
		if (!change || !this.#send(part, change)) return;
		known.told = mine;
		for (const key of Object.keys(change)) known.coming.set(key, (known.coming.get(key) ?? 0) + 1);
	}

	/**
	 * A change the room took, this device's `own` or another's. What this device should have in
	 * place of `mine`, or undefined when nothing is new to it.
	 */
	hear(part: string, change: unknown, own: boolean, mine: DeskValue): DeskValue | undefined {
		if (!isDeskValue(change)) return undefined;
		const known = this.#part(part);
		if (own) {
			for (const key of Object.keys(change)) {
				const left = (known.coming.get(key) ?? 0) - 1;
				if (left > 0) known.coming.set(key, left);
				else known.coming.delete(key);
			}
			return undefined;
		}
		// This device's own change to an entry is later in the room's order, so it stands.
		const news = Object.fromEntries(
			Object.entries(change).filter(([key]) => !known.coming.has(key))
		);
		known.told = withDeskChange(known.told, news);
		const next = withDeskChange(mine, news);
		return deskChange(mine, next) && next;
	}

	/**
	 * The room's whole `part`, as this device joins or comes back. What it changed meanwhile goes
	 * on top, and to the room; the first time, the room's stands. Undefined when it has it already.
	 */
	catchUp(part: string, theirs: unknown, mine: DeskValue): DeskValue | undefined {
		if (!isDeskValue(theirs)) return undefined;
		const known = this.#parts.get(part);
		const meanwhile = known ? (deskChange(known.told, mine) ?? {}) : {};
		// Sent, and perhaps lost with the line.
		const unsure = Object.fromEntries(
			[...(known?.coming.keys() ?? [])].map((key) => [key, mine[key] ?? null])
		);
		this.#parts.set(part, { told: theirs, coming: new Map() });
		const next = withDeskChange(theirs, { ...unsure, ...meanwhile });
		this.changed(part, next);
		return deskChange(mine, next) && next;
	}

	#part(part: string): Part {
		let known = this.#parts.get(part);
		if (!known) this.#parts.set(part, (known = { told: {}, coming: new Map() }));
		return known;
	}
}
