/**
 * Writes the list of code libraries on the Credits page: every library inside the website and
 * inside the apps, with its licence. MIT, Apache 2.0 and the rest ask that their text goes
 * where the library goes.
 *
 * - The website's come from the built files' source maps, so a library that is only used by the
 *   server, a test or a tool isn't listed, and from Cargo for the PDF reader's pictures.
 * - The apps' come from Cargo and Go, for the systems we build for (`TARGETS`), without what
 *   only runs while building.
 *
 * It writes `list.json` (names and licences, in the Credits page's own code), `texts.json` (the
 * licences, downloaded when one is opened) and `scripts/lib/libraries-left-out.json` (what the
 * lock files hold and nobody is given). `scripts/licences.test.ts` fails when a lock file has a
 * library that is in neither.
 *
 * Usage: `npm run licences`, with Cargo and Go installed. It builds the site first.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, globSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	crateNames,
	goNames,
	npmNames,
	theLicence,
	type Library,
	type LibraryList
} from './lib/libraries.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const at = (path: string) => join(root, path);
const read = (path: string) => readFileSync(path, 'utf8');
const json = (path: string) => JSON.parse(read(path));
const run = (command: string, args: string[], cwd: string) =>
	execFileSync(command, args, { cwd: at(cwd), encoding: 'utf8', maxBuffer: 1 << 28 });

/** The systems the apps are built for (.github/workflows/app.yml). */
const TARGETS = [
	'x86_64-pc-windows-msvc',
	'aarch64-apple-darwin',
	'x86_64-apple-darwin',
	'x86_64-unknown-linux-gnu',
	'aarch64-linux-android',
	'aarch64-apple-ios'
];

/**
 * Files the site serves as they are, so no source map names them (vite.config.ts `filesOnUse`),
 * then what two of its libraries were already built with.
 */
const SERVED_WHOLE = [
	'tesseract.js-core',
	'@tesseract.js-data/eng',
	...['bmp-js', 'idb-keyval', 'is-url', 'wasm-feature-detect', 'zlibjs'], // tesseract.js
	...['onnxruntime-common', 'flatbuffers'] // onnxruntime-web
];

/** Whose copyright a package without a licence file is, from its own repository or metadata. */
const HOLDERS: Record<string, string> = {
	'@ark-ui/svelte': 'Chakra Systems',
	'onnxruntime-web': 'Microsoft Corporation'
};

/** A crate whose licence file is only in the crate it is published beside. */
const SAME_TEXT: Record<string, string> = {
	'alloc-stdlib': 'alloc-no-stdlib',
	selectors: 'cssparser'
};

/** A crate that offers a choice of licences and comes with the text of only this one. */
const ONLY_TEXT: Record<string, string> = { 'brotli-decompressor': 'BSD-3-Clause' };

const LICENCE_FILE = /^(licen[cs]e|copying|unlicense|copyright)/i;
const NOTICE_FILE = /^notice/i;

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;
const apache = () => read(at('node_modules/pdfjs-dist/LICENSE'));

const without: string[] = [];

/** The licence text a package came with, or the licence's own text when it came with none. */
function textOf(name: string, dir: string, licence: string, authors: string): string {
	const files = readdirSync(dir, { withFileTypes: true })
		.filter((file) => file.isFile())
		.map((file) => file.name)
		.filter((file) => LICENCE_FILE.test(file) || NOTICE_FILE.test(file));
	// A choice of licences comes as a file each, such as LICENSE-MIT: only the one we chose.
	const wanted = (file: string) => {
		const of = /(mit|apache|unlicense|bsd|zlib|isc|cc0|boost|bsl|lgpl|gpl|mpl|0bsd)/i.exec(
			file.replace(/^unlicense/i, 'x-unlicense')
		)?.[1];
		return !of || licence.toLowerCase().includes(of.toLowerCase());
	};
	const chosen = files.filter((file) => NOTICE_FILE.test(file) || wanted(file));
	const texts = chosen.map((file) => read(join(dir, file)).replaceAll('\r\n', '\n').trim());
	if (texts.length) return texts.join('\n\n');
	without.push(`${name} (${licence})`);
	const holder = HOLDERS[name] ?? (authors || `The ${name} authors`);
	if (licence === 'MIT') return `MIT License\n\nCopyright (c) ${holder}\n\n${MIT}`;
	if (licence.startsWith('Apache-2.0')) return `Copyright ${holder}\n\n${apache().trim()}`;
	throw new Error(`${name} (${licence}) has no licence text in ${dir}`);
}

type Found = { name: string; licence: string; page: string; text: string };

function website(): Found[] {
	const maps = globSync('.svelte-kit/output/client/**/*.map', { cwd: root });
	if (!maps.length) throw new Error('Build the site first: npm run licences');
	const names = new Set(SERVED_WHOLE);
	for (const map of maps)
		for (const source of json(at(map)).sources as string[]) {
			const inside = [...source.matchAll(/node_modules\/((?:@[^/]+\/)?[^/]+)/g)].pop();
			if (inside) names.add(inside[1]);
		}
	// The fonts are files, so no map names them either.
	for (const name of Object.keys(json(at('package.json')).dependencies))
		if (name.startsWith('@fontsource/')) names.add(name);
	return [...names].map((name) => {
		const dir = at(`node_modules/${name}`);
		const { license, author } = json(join(dir, 'package.json'));
		const licence = theLicence(license);
		const by = typeof author === 'string' ? author : (author?.name ?? '');
		const text = textOf(name, dir, licence, by.replace(/ [<(].*/, ''));
		return { name, licence, page: `https://www.npmjs.com/package/${name}`, text };
	});
}

type Crate = {
	name: string;
	version: string;
	license: string | null;
	manifest_path: string;
	authors: string[];
	source: string | null;
};

function crates(program: string, targets: readonly string[], more: string[] = []): Found[] {
	const shipped = new Set(
		targets.flatMap((target) =>
			run(
				'cargo',
				[
					'tree',
					...more,
					'--locked',
					'-e',
					'normal,no-proc-macro',
					'--target',
					target,
					'--prefix',
					'none'
				],
				program
			)
				.split('\n')
				.map((line) => line.split(' ').slice(0, 2).join(' '))
		)
	);
	const { packages } = JSON.parse(
		run('cargo', ['metadata', ...more, '--locked', '--format-version', '1'], program)
	) as { packages: Crate[] };
	const folder = (crate: Crate) => {
		const beside = packages.find(({ name }) => name === SAME_TEXT[crate.name]);
		return dirname((beside ?? crate).manifest_path);
	};
	return packages
		.filter((crate) => crate.source && shipped.has(`${crate.name} v${crate.version}`))
		.map((crate) => {
			const licence = ONLY_TEXT[crate.name] ?? theLicence(crate.license ?? '');
			const by = crate.authors.map((author) => author.replace(/ <.*/, '')).join(', ');
			const text = textOf(crate.name, folder(crate), licence, by);
			return { name: crate.name, licence, page: `https://crates.io/crates/${crate.name}`, text };
		});
}

/** What each Go library's licence is, as Go's own files don't say. */
function goLicence(name: string, text: string): string {
	if (/Apache License/.test(text)) return 'Apache-2.0';
	if (/Permission is hereby granted, free of charge/.test(text)) return 'MIT';
	if (/Permission to use, copy, modify, and\/?(or)? ?distribute/.test(text)) return 'ISC';
	if (/Neither the name/.test(text)) return 'BSD-3-Clause';
	if (/Redistribution and use in source and binary forms/.test(text)) return 'BSD-2-Clause';
	throw new Error(`Which licence is ${name}'s?`);
}

function goModules(): Found[] {
	const engine = 'programs/call-host/engine';
	const lines = ['windows', 'darwin', 'linux'].flatMap((os) =>
		execFileSync(
			'go',
			['list', '-deps', '-f', '{{with .Module}}{{.Path}} {{.Dir}}{{end}}', './...'],
			{ cwd: at(engine), encoding: 'utf8', env: { ...process.env, GOOS: os, CGO_ENABLED: '0' } }
		).split('\n')
	);
	const modules = [...new Set(lines)]
		.filter((line) => line.includes('/pkg/mod/'))
		.map((line) => line.split(' ') as [string, string]);
	const goRoot = run('go', ['env', 'GOROOT'], engine).trim();
	return [...modules, ['Go', goRoot] as [string, string]].map(([name, dir]) => {
		const text = textOf(name, dir, '', '');
		const page = name === 'Go' ? 'https://go.dev' : `https://pkg.go.dev/${name}`;
		return { name, licence: goLicence(name, text), page, text };
	});
}

/** What Rust and Gradle put in the apps without a lock file of ours naming it. */
function others(): Found[] {
	const text = apache().trim();
	const google = 'https://developer.android.com/jetpack/androidx';
	return [
		{
			name: 'Rust',
			licence: 'MIT',
			page: 'https://www.rust-lang.org',
			text: `MIT License\n\nCopyright (c) The Rust Project Contributors\n\n${MIT}`
		},
		{
			name: 'AndroidX',
			licence: 'Apache-2.0',
			page: google,
			text: `Copyright The Android Open Source Project\n\n${text}`
		},
		{
			name: 'Kotlin',
			licence: 'Apache-2.0',
			page: 'https://kotlinlang.org',
			text: `Copyright JetBrains s.r.o. and Kotlin Programming Language contributors\n\n${text}`
		},
		{
			name: 'UnifiedPush',
			licence: 'Apache-2.0',
			page: 'https://unifiedpush.org',
			text: `Copyright The UnifiedPush authors\n\n${text}`
		}
	];
}

const texts: string[] = [];

function listed(found: Found[]): Library[] {
	const byName = new Map<string, Found>();
	for (const one of found) byName.set(one.name, one);
	return [...byName.values()]
		.sort((a, b) => a.name.replace(/^@/, '').localeCompare(b.name.replace(/^@/, ''), 'en'))
		.map(({ name, licence, page, text }) => {
			let index = texts.indexOf(text);
			if (index < 0) index = texts.push(text) - 1;
			return { name, licence, page, text: index };
		});
}

const list: LibraryList = {
	website: listed([
		...website(),
		...crates('programs/pdf-pictures', ['wasm32-unknown-unknown'], ['--all-features'])
	]),
	apps: listed([...crates('programs/app', TARGETS), ...goModules(), ...others()])
};

const names = {
	website: npmNames(root),
	pictures: crateNames(root, 'programs/pdf-pictures'),
	crates: crateNames(root),
	go: goNames(root)
};
const inSite = new Set(list.website.map((one) => one.name));
const inApps = new Set(list.apps.map((one) => one.name));
const leftOut = {
	website: names.website.filter((name) => !inSite.has(name)),
	pictures: names.pictures.filter((name) => !inSite.has(name)),
	crates: names.crates.filter((name) => !inApps.has(name)),
	go: names.go.filter((name) => !inApps.has(name))
};

const out = at('src/lib/features/about/libraries');
if (!existsSync(out)) mkdirSync(out);
const write = (path: string, value: unknown) =>
	writeFileSync(path, `${JSON.stringify(value, null, '\t')}\n`);
write(join(out, 'list.json'), list);
write(join(out, 'texts.json'), texts);
write(at('scripts/lib/libraries-left-out.json'), leftOut);
run(
	'npx',
	[
		'prettier',
		'--write',
		join(out, 'list.json'),
		join(out, 'texts.json'),
		'scripts/lib/libraries-left-out.json'
	],
	'.'
);
console.log(
	`${list.website.length} in the website, ${list.apps.length} in the apps, ${texts.length} texts.`
);
if (without.length)
	console.log(`No licence file, so its licence's own text: ${without.join(', ')}`);
