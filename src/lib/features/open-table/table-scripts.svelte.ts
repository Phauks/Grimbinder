/**
 * An imported table's scripts while they run, on the device that runs the room (script-box.ts):
 * the room tells them what happens at the table, and what they do goes to the room, which checks
 * it. One table's at a time, and they go on while this device is elsewhere in the app.
 */
import type { ScriptChange } from '#lib/core/open-table/script-change.ts';
import type { ScriptPerson } from '#lib/core/tabletop-simulator/scripts/runner.ts';
import type { ScriptSource } from '#lib/core/tabletop-simulator/scripts/source.ts';
import type { RoomHost } from '#lib/features/room/host.svelte.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import {
	dropOldScripts,
	forgetScripts,
	keepScripts,
	keptScripts,
	startAgain,
	type KeptScripts
} from './kept-scripts.ts';
import { openScriptBox, type ScriptBox } from './script-box.ts';
import type { FromScripts } from './script-worker.ts';

const PING_MS = 5_000;
/** One that hasn't answered for this long never will. */
const DEAD_MS = 20_000;
/** What one message to the room may hold, below its own limit (`MAX_GRIMOIRE_BYTES`). */
const MAX_CHANGE = 600_000;
const MAX_PROBLEMS = 20;

export interface ScriptProblem {
	script: string;
	problem: string;
}

/** A change too large for one message, in parts to be made one after the other. */
function inParts<T extends { set: readonly unknown[]; gone: readonly unknown[] }>(change: T): T[] {
	const sets: unknown[][] = [[]];
	let length = 0;
	for (const one of change.set) {
		const more = JSON.stringify(one).length;
		if (length && length + more > MAX_CHANGE) {
			sets.push([]);
			length = 0;
		}
		sets.at(-1)!.push(one);
		length += more;
	}
	const [first, ...rest] = sets;
	return [{ ...change, set: first }, ...rest.map((set) => ({ set, gone: [] }) as unknown as T)];
}

class TableScripts {
	/** The scripts of the table that is out, when it has any. */
	kept = $state.raw<KeptScripts>();
	state = $state<'off' | 'starting' | 'on' | 'failed'>('off');
	/** Commands they used that do nothing here. */
	missing = $state.raw<readonly string[]>([]);
	problems = $state.raw<readonly ScriptProblem[]>([]);
	#host: RoomHost | undefined;
	#box: ScriptBox | undefined;
	#people: ScriptPerson[] = [];
	#timer: ReturnType<typeof setInterval> | undefined;
	#heard = 0;
	/** Counts the starts, so one that was stopped while it loaded comes to nothing. */
	#start = 0;

	/** The table this device's room has out now: scripts of another one end. */
	async at(host: RoomHost, table: string | undefined): Promise<void> {
		this.#host = host;
		if (this.kept?.table === table) return this.#settle();
		this.#end();
		this.kept = undefined;
		if (!table) return this.#settle();
		const turn = this.#start;
		const kept = await keptScripts(table);
		// Another table was opened while these were read.
		if (turn !== this.#start) return;
		this.kept = kept;
		if (this.kept && startAgain(this.kept)) await this.start();
		else this.#settle();
	}

	/** None run here, which the room may not know: they were stopped while it was out of reach. */
	#settle(): void {
		if (this.state === 'off' || this.state === 'failed')
			this.#host?.send({ type: 'table-script-stop' });
	}

	/** A table with scripts was just opened; they wait for a yes. */
	async opened(host: RoomHost, table: string, source: ScriptSource | undefined): Promise<void> {
		this.#end();
		this.#host = host;
		this.kept = source && { table, source, on: false, at: Date.now() };
		await (this.kept ? keepScripts(this.kept) : forgetScripts(table));
		await dropOldScripts();
	}

	/** The table was put away, and is nowhere to come back to. */
	putAway(table: string): void {
		this.#end();
		this.kept = undefined;
		void forgetScripts(table);
	}

	async start(): Promise<void> {
		const { kept } = this;
		if (!kept || this.state === 'on' || this.state === 'starting') return;
		this.state = 'starting';
		this.missing = [];
		this.problems = [];
		const start = ++this.#start;
		try {
			const box = await openScriptBox((message) => this.#hear(message));
			if (start !== this.#start) return box.close();
			this.#box = box;
			box.send({ type: 'start', source: kept.source, saved: kept.saved, screens: kept.screens });
			box.send({ type: 'people', people: this.#people });
			const host = this.#host!;
			const ask = () => host.send({ type: 'table-script-start' });
			// Asked at the start for the whole table, and again when the connection is back.
			host.scripts = {
				hear: (feed) => (feed.type === 'waiting' ? this.#waits(feed.names) : box.send(feed)),
				opened: ask,
				left: () => this.#left()
			};
			this.state = 'on';
			ask();
			this.#watch();
			this.#keep({ on: true });
		} catch {
			if (start === this.#start) this.state = 'failed';
		}
	}

	stop(): void {
		this.#end();
		this.#keep({ on: false });
	}

	seat(people: ScriptPerson[]): void {
		if (JSON.stringify(people) === JSON.stringify(this.#people)) return;
		this.#people = people;
		this.#box?.send({ type: 'people', people });
	}

	/** The room starts none while someone holds cards who can't be told of it first. */
	#waits(names: string[]): void {
		this.stop();
		toast(t('open-table.scripts.waiting', { names: intl.list(names) }));
	}

	#end(): void {
		this.#start++;
		clearInterval(this.#timer);
		if (this.#box) this.#host?.send({ type: 'table-script-stop' });
		this.#box?.close();
		this.#box = undefined;
		if (this.#host) this.#host.scripts = undefined;
		this.state = 'off';
	}

	/** This device runs that room no more, or not now; back at its table, they start again. */
	#left(): void {
		this.#end();
		this.kept = undefined;
	}

	#keep(change: Partial<KeptScripts>): void {
		if (!this.kept) return;
		this.kept = { ...this.kept, ...change, at: Date.now() };
		void keepScripts(this.kept);
	}

	/** Ends one that never answers, such as a script that goes round for ever. */
	#watch(): void {
		this.#heard = Date.now();
		let asked = Date.now();
		this.#timer = setInterval(() => {
			// The device slept: it had no chance to answer.
			if (Date.now() - asked > 2 * PING_MS) this.#heard = Date.now();
			asked = Date.now();
			if (Date.now() - this.#heard > DEAD_MS) {
				this.#end();
				this.state = 'failed';
			} else this.#box?.send({ type: 'ping' });
		}, PING_MS);
	}

	#hear(message: FromScripts): void {
		this.#heard = Date.now();
		switch (message.type) {
			case 'change':
				return this.#change(message.turn, message.n, message.change);
			case 'say': {
				const { words, loud, to } = message;
				return this.#send({ type: 'table-script-say', words, loud, ...(to ? { to } : {}) });
			}
			case 'buttons':
				return this.#send({ ...message, type: 'table-script-buttons' });
			case 'screens':
				for (const part of inParts(message)) this.#send({ ...part, type: 'table-script-screens' });
				return;
			case 'missing':
				this.missing = [...this.missing, message.name].slice(0, 200);
				return;
			case 'problem': {
				const { script, problem } = message;
				if (!this.problems.some((p) => p.script === script && p.problem === problem))
					this.problems = [...this.problems, { script, problem }].slice(-MAX_PROBLEMS);
				return;
			}
			case 'saved':
				this.#keep({ saved: message.saved, screens: message.screens });
		}
	}

	/** The room says it has made the change once it has the last part. */
	#change(turn: number, n: number, { set, gone }: ScriptChange): void {
		const parts = inParts({ set, gone });
		const last = parts.length - 1;
		for (const [at, change] of parts.entries())
			this.#send({ type: 'table-script-change', turn, ...(at === last ? { n } : {}), change });
	}

	#send(message: Parameters<RoomHost['send']>[0]): void {
		this.#host?.send(message);
	}
}

export const tableScripts = new TableScripts();
