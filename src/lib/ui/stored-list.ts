/**
 * A list kept under one key on this device, which something else can follow: account sync hears
 * each change made here (`onChange`) and puts the account's list in place (`show`), which isn't
 * told back.
 */
import { readStored, writeStored } from './stored.ts';

export class StoredList<T> {
	#tell: ((before: readonly T[], next: readonly T[]) => void) | undefined;

	constructor(
		private readonly key: string,
		/** Whether a stored item is one this build reads; others are dropped. */
		private readonly is: (raw: unknown) => raw is T
	) {}

	read(): T[] {
		const raw = readStored(this.key);
		return Array.isArray(raw) ? raw.filter(this.is) : [];
	}

	/** Stores the list as changed here. */
	write(next: readonly T[]): void {
		const before = this.read();
		writeStored(this.key, next);
		this.#tell?.(before, next);
	}

	/** Stores the account's list. */
	show(next: readonly T[]): void {
		writeStored(this.key, next);
	}

	onChange(tell: (before: readonly T[], next: readonly T[]) => void): void {
		this.#tell = tell;
	}
}
