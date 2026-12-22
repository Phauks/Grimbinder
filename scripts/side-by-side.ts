/**
 * Runs npm scripts at the same time and fails if any of them fails, for checks that don't depend
 * on each other. Each one's output is printed whole when it finishes, so two never mix.
 *
 * `node scripts/side-by-side.ts --run check:types lint`; `npm run check:lint` (in `npm run verify`
 * and CI) generates the types both read first, since ESLint reads them too.
 */
import { spawn } from 'node:child_process';

export type ScriptResult = { name: string; code: number; output: string; seconds: number };

/** Runs one command to its end, whatever its exit code, collecting what it prints. */
export function runScript(name: string, command: string, args: string[]): Promise<ScriptResult> {
	const started = Date.now();
	return new Promise((resolve) => {
		const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
		const chunks: Buffer[] = [];
		child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
		child.stderr.on('data', (chunk: Buffer) => chunks.push(chunk));
		const done = (code: number, extra = '') =>
			resolve({
				name,
				code,
				output: Buffer.concat(chunks).toString() + extra,
				seconds: Math.round((Date.now() - started) / 1000)
			});
		child.on('error', (error) => done(1, `${error.message}\n`));
		// A script stopped by a signal has no exit code: that is a failure too.
		child.on('close', (code) => done(code ?? 1));
	});
}

/** One line per script: how it ended and how long it took. */
export function resultLines(results: readonly ScriptResult[]): string[] {
	return results.map(
		({ name, code, seconds }) => `${name}: ${code === 0 ? 'passed' : 'FAILED'} in ${seconds} s`
	);
}

if (process.argv.includes('--run')) {
	const names = process.argv.slice(process.argv.indexOf('--run') + 1);
	const results = await Promise.all(
		names.map(async (name) => {
			const result = await runScript(name, 'npm', ['run', name]);
			process.stdout.write(result.output);
			return result;
		})
	);
	console.log(['', ...resultLines(results)].join('\n'));
	if (results.length === 0 || results.some((r) => r.code !== 0)) process.exit(1);
}
