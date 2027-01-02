/**
 * Works out a throw of dice in a worker, because ten dice take a phone up to a second, in which
 * nothing on the page would move (Trevor, 2027-01-01: "Rolling 10 dice doesn't roll them, they
 * glitch and then are at the end"). Where a worker can't be had the page does it itself.
 */
import {
	answerThrow,
	type DieFlight,
	type TableDie,
	type ThrowAsk
} from '#lib/core/open-table/dice-3d/table-throw.ts';
import ThrowWorker from './throw.worker.ts?worker';

const waiting = new Map<number, { ask: ThrowAsk; done: (flights: DieFlight[]) => void }>();
let worker: Worker | undefined;
let failed = false;
let asked = 0;

function giveUp(): void {
	failed = true;
	worker?.terminate();
	worker = undefined;
	for (const { ask, done } of waiting.values()) done(answerThrow(ask));
	waiting.clear();
}

function workerNow(): Worker | undefined {
	if (worker || failed) return worker;
	try {
		worker = new ThrowWorker();
		worker.onerror = giveUp;
		worker.onmessage = ({ data }: MessageEvent<{ id: number; flights: DieFlight[] }>) => {
			waiting.get(data.id)?.done(data.flights);
			waiting.delete(data.id);
		};
	} catch {
		failed = true;
	}
	return worker;
}

// Starting one takes a moment, which the first roll needn't wait for.
workerNow();

/** Only what the throw needs, as pictures on a die can't be sent. */
const bare = (die: TableDie): TableDie => {
	const { id, sides, up, rolls, x, y, width, turn, tray } = die;
	return { id, sides, up, rolls, x, y, width, turn, ...(tray && { tray: { ...tray } }) };
};

export function throwAside({ thrown, all, lies, table }: ThrowAsk): Promise<DieFlight[]> {
	const { width, height } = table;
	const ask = { thrown: thrown.map(bare), all: all.map(bare), lies, table: { width, height } };
	const to = workerNow();
	if (!to) return Promise.resolve(answerThrow(ask));
	const id = ++asked;
	return new Promise((done) => {
		waiting.set(id, { ask, done });
		to.postMessage({ id, ask });
	});
}
