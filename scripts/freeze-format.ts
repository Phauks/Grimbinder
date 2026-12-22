/**
 * Freezes files of every kind as the format's current revision writes them, in
 * `src/lib/core/modes/kept-files/revision-<n>.json`, and records again what the files of older
 * revisions read as after the new step. It runs once per revision: a frozen file is never
 * rewritten without the revision going up, so a change to how shared files read can't pass
 * unnoticed (Trevor, 2026-12-22). Run again at the same revision, it only adds the samples that
 * are new since: a kind of game or file the format gained without older files changing.
 *
 * Usage: raise `GAME_MODE_REVISION`, add its step in `kept-files.ts`, then `npm run format:freeze`.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { format, resolveConfig } from 'prettier';
import { fileURLToPath } from 'node:url';
import { GAME_MODE_REVISION } from '../src/lib/core/modes/guide-fields.ts';
import {
	frozenFiles,
	frozenPath,
	frozenRevisions,
	readFrozen,
	sampleFiles,
	unstampedFile
} from '../src/lib/core/modes/kept-files.test-support.ts';

const path = frozenPath(GAME_MODE_REVISION);

async function freeze(revision: number, files: Record<string, unknown>[]) {
	const frozen = files.map((file) => {
		const reads = readFrozen(file);
		if (typeof reads === 'object' && reads !== null && 'issues' in reads)
			throw new Error(`${String(file.id)} doesn't read: ${JSON.stringify(reads.issues)}`);
		return isDeepStrictEqual(reads, unstampedFile(file)) ? { file } : { file, reads };
	});
	const to = fileURLToPath(frozenPath(revision));
	const text = await format(JSON.stringify(frozen), {
		...(await resolveConfig(to)),
		parser: 'json'
	});
	writeFileSync(to, text);
	console.log(`Froze ${files.length} files at revision ${revision}`);
}

if (existsSync(path)) {
	const kept = frozenFiles(GAME_MODE_REVISION).map((f) => f.file);
	const added = sampleFiles().filter((file) => !kept.some((k) => k.id === file.id));
	if (!added.length) {
		console.error(
			`Revision ${GAME_MODE_REVISION} is frozen already. If older files must be converted, raise GAME_MODE_REVISION and add its step first; if not, nothing needs freezing.`
		);
		process.exit(1);
	}
	await freeze(GAME_MODE_REVISION, [...kept, ...added]);
} else {
	for (const revision of frozenRevisions())
		await freeze(
			revision,
			frozenFiles(revision).map((f) => f.file)
		);
	await freeze(GAME_MODE_REVISION, sampleFiles());
}
