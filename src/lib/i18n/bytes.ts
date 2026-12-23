import { intl } from './locale.svelte.ts';

/** The most a file may be: exact, so in kilobytes until it is a whole megabyte or more. */
export const formatMaxBytes = (bytes: number): string =>
	bytes >= 1_000_000
		? formatBytes(bytes)
		: intl.number(bytes / 1000, { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 0 });

/**
 * A size in the reader's locale: gigabytes to one decimal from 1 GB, megabytes from 0.1 MB,
 * kilobytes below (Settings > Data, the update download in About).
 */
export function formatBytes(bytes: number): string {
	const mb = bytes / 1_000_000;
	if (mb >= 1000)
		return intl.number(mb / 1000, { style: 'unit', unit: 'gigabyte', maximumFractionDigits: 1 });
	return mb >= 0.1
		? intl.number(mb, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 })
		: intl.number(bytes / 1000, { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 0 });
}
