/** What `scripts/licences.ts` and its test both read: the libraries the lock files name. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** A library on the Credits page; `text` is its licence's place in `texts.json`. */
export type Library = { name: string; licence: string; page: string; text: number };
export type LibraryList = { website: Library[]; apps: Library[] };

const read = (root: string, path: string) => readFileSync(join(root, path), 'utf8');
const sorted = (names: Iterable<string>) => [...new Set(names)].sort();

/** npm packages the lock file has for running the site, not only for building or testing it. */
export function npmNames(root: string): string[] {
	const { packages } = JSON.parse(read(root, 'package-lock.json')) as {
		packages: Record<string, { dev?: boolean; devOptional?: boolean; optional?: boolean }>;
	};
	return sorted(
		Object.entries(packages)
			.filter(([path, entry]) => path && !entry.dev && !entry.devOptional && !entry.optional)
			.map(([path]) => path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length))
	);
}

const CARGO_LOCKS = ['programs/app/Cargo.lock', 'programs/call-host/app/Cargo.lock'];

/** Every crate the apps' lock files name; ours have no `source`. */
export function crateNames(root: string): string[] {
	return sorted(
		CARGO_LOCKS.flatMap((lock) =>
			read(root, lock)
				.split('[[package]]')
				.filter((entry) => entry.includes('\nsource = '))
				.map((entry) => /\nname = "([^"]+)"/.exec(entry)![1])
		)
	);
}

/** Every module the call engine requires. */
export function goNames(root: string): string[] {
	return sorted(
		[...read(root, 'programs/call-host/engine/go.mod').matchAll(/^\t(\S+) v\S+/gm)].map((m) => m[1])
	);
}

/** With a choice of licences, in this order, the one we take. */
const PREFERRED = [
	'MIT',
	'CC0-1.0',
	'Apache-2.0',
	'BSD-3-Clause',
	'ISC',
	'Zlib',
	'0BSD',
	'Unlicense'
];

/** The licence we use a library under: one of its choice, or all it asks for together. */
export function theLicence(expression: string): string {
	const whole = expression.replaceAll(/\s*\/\s*/g, ' OR ').trim();
	if (!whole) throw new Error('A library with no licence');
	return whole
		.split(/ AND (?![^(]*\))/)
		.map((part) => {
			const choice = part.replace(/^\((.*)\)$/, '$1').split(' OR ');
			return PREFERRED.find((one) => choice.includes(one)) ?? choice[0];
		})
		.join(' and ');
}
