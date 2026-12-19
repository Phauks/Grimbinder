/**
 * Every probe a test may use (`format.ts`), by the id a tests file names it with: each file in
 * this folder that exports `probe`. A new question for tests is a new file here, with its own
 * test in `item-tests.test.ts` or a tests file that uses it.
 */
import type { Probe } from './probe.ts';

const modules: Record<string, { probe?: Probe }> = import.meta.glob('./*.ts', { eager: true });

export const PROBES: Record<string, Probe> = Object.fromEntries(
	Object.values(modules)
		.flatMap((m) => (m.probe ? [m.probe] : []))
		.sort((a, b) => a.id.localeCompare(b.id))
		.map((p) => [p.id, p])
);

export type ProbeId = string;
