/** Helpers the scripts that write files from public sources share. */
import { createHash } from 'node:crypto';

export function sha256(data: Buffer | string): string {
	return createHash('sha256').update(data).digest('hex');
}

/** Reads `--name value` options. */
export function option(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`);
	if (i === -1) return undefined;
	const value = process.argv[i + 1];
	if (value === undefined || value.startsWith('--')) throw new Error(`--${name} needs a value`);
	return value;
}
