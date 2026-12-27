/**
 * How several devices keep one file the same (plan M214): the server puts everyone's steps in
 * one order and sends them back to everyone, and each device shows the server's file with its
 * own steps that haven't come back yet on top. Whatever order they are made in, all end alike.
 */
import { type Place, type Step, stepsBetween, withSteps } from './steps.ts';

/** A device's own change: its steps, numbered as that device made them. */
export interface Change {
	n: number;
	steps: Step[];
}

/** A change in the server's order, and whose it was. */
export interface Ordered extends Change {
	seq: number;
	by: string;
}

/** A device's copy as it is kept on the device. */
export interface SavedCopy {
	file: unknown;
	seq: number;
	n: number;
	waiting: Change[];
}

/** The most renames remembered: a change on its way when an entry was renamed still finds it. */
const RENAMES_KEPT = 500;

/** How many of its changes a device can send again: more than it makes between two saves. */
const RECENT_KEPT = 100;

const isRename = (step: Step): step is Step & { do: 'set'; value: string } => {
	const entry = step.to.at(-2);
	return (
		step.do === 'set' &&
		step.to.at(-1) === 'id' &&
		typeof step.value === 'string' &&
		typeof entry === 'object' &&
		'id' in entry
	);
};

/** The server's side: the file, and the order of what was done to it. */
export class DraftOrder {
	/** What each renamed entry goes by now, by its list and old id. */
	readonly #renamed = new Map<string, string>();

	constructor(
		public file: unknown,
		public seq = 0
	) {}

	/** What a change comes to here: its steps, aimed at entries by the ids they have now. */
	aim(steps: readonly Step[]): { steps: Step[]; file: unknown } {
		let file = this.file;
		const aimed = steps.map((raw) => {
			const step = this.#follow(raw);
			file = withSteps(file, [step]);
			if (isRename(step)) this.#remember(step.to.slice(0, -2), step.to.at(-2), step.value);
			return step;
		});
		return { steps: aimed, file };
	}

	/** Takes a change that was aimed. */
	take(by: string, n: number, { steps, file }: { steps: Step[]; file: unknown }): Ordered {
		this.file = file;
		return { seq: ++this.seq, by, n, steps };
	}

	#remember(list: Place, entry: Place[number] | undefined, id: string): void {
		if (typeof entry !== 'object' || !('id' in entry) || entry.id === id) return;
		// What takes a name back leads nowhere else any more.
		this.#renamed.delete(this.#key(list, id));
		this.#renamed.set(this.#key(list, entry.id), id);
		if (this.#renamed.size > RENAMES_KEPT) {
			this.#renamed.delete(this.#renamed.keys().next().value as string);
		}
	}

	#key = (list: Place, id: string): string => JSON.stringify([list, id]);

	#now(list: Place, id: string): string {
		let name = id;
		for (let hops = 0; hops < RENAMES_KEPT; hops++) {
			const next = this.#renamed.get(this.#key(list, name));
			if (next === undefined) break;
			name = next;
		}
		return name;
	}

	/** The place under the ids its entries have now. */
	follow(place: Place): Place {
		const to: Place[number][] = [];
		for (const part of place) {
			to.push(typeof part === 'object' && 'id' in part ? { id: this.#now(to, part.id) } : part);
		}
		return to;
	}

	#follow(step: Step): Step {
		const to = this.follow(step.to);
		if (step.do === 'set') return { ...step, to };
		if (step.do === 'add') this.#renamed.delete(this.#key(to, step.value.id));
		const after = step.after === undefined ? {} : { after: this.#now(to, step.after) };
		return step.do === 'add'
			? { ...step, to, ...after }
			: { ...step, to, id: this.#now(to, step.id), ...after };
	}
}

/** A device's side: the file as it shows it, and its changes the server hasn't ordered yet. */
export class DraftCopy {
	#base: unknown;
	#file: unknown;
	#seq: number;
	#n = 0;
	#waiting: Change[] = [];
	/** Its last changes that came back, which a server that stopped may not have saved. */
	#recent: Change[] = [];

	constructor(file: unknown, seq: number) {
		this.#base = this.#file = file;
		this.#seq = seq;
	}

	get file(): unknown {
		return this.#file;
	}

	get seq(): number {
		return this.#seq;
	}

	/** What a device keeps to carry on from after it was closed, with changes still to send. */
	get saved(): SavedCopy {
		return { file: this.#base, seq: this.#seq, n: this.#n, waiting: this.#waiting };
	}

	static from({ file, seq, n, waiting }: SavedCopy): DraftCopy {
		const copy = new DraftCopy(file, seq);
		copy.#n = n;
		copy.#waiting = waiting;
		copy.#show();
		return copy;
	}

	/** Changes that haven't come back: sent again when the connection was lost. */
	get waiting(): readonly Change[] {
		return this.#waiting;
	}

	/** Changes the file here at once; what to send, or undefined when nothing changed. */
	edit(file: unknown): Change | undefined {
		const steps = stepsBetween(this.#file, file);
		if (!steps.length) return undefined;
		this.#file = file;
		const change = { n: ++this.#n, steps };
		this.#waiting = [...this.#waiting, change];
		return change;
	}

	/** Takes the next change in the server's order; false when one before it never arrived. */
	hear({ seq, n, steps }: Ordered, mine: boolean): boolean {
		if (seq !== this.#seq + 1) return false;
		this.#seq = seq;
		this.#base = withSteps(this.#base, steps);
		if (mine) {
			const back = this.#waiting.filter((change) => change.n <= n);
			this.#recent = [...this.#recent, ...back].slice(-RECENT_KEPT);
			this.#waiting = this.#waiting.filter((change) => change.n > n);
		}
		this.#show();
		return true;
	}

	/** The server refused this change; the others that wait stay. */
	drop(n: number): void {
		this.#waiting = this.#waiting.filter((change) => change.n !== n);
		this.#show();
	}

	/**
	 * Starts from the server's file again, after a lost connection. `heard` is the last of this
	 * device's changes that it holds: later ones stay on top, to be sent again. Without it this is
	 * another draft than before, and only what never arrived goes on top.
	 */
	restart(file: unknown, seq: number, heard?: number): void {
		this.#base = file;
		this.#seq = seq;
		if (heard !== undefined) {
			this.#waiting = [...this.#recent, ...this.#waiting].filter((change) => change.n > heard);
		}
		this.#recent = [];
		this.#show();
	}

	#show(): void {
		this.#file = this.#waiting.reduce((file, { steps }) => withSteps(file, steps), this.#base);
	}
}
