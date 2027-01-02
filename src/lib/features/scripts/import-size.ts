/**
 * How large a file Import takes (Trevor, 2026-12-31: "You can increase the 1mb limit"). A pack, or
 * a script that holds its pictures, is far larger than a script that links to them.
 */
import { isArtPackFile } from '#lib/core/art/art-pack.ts';
import { parseRelaxed } from '#lib/core/data/relaxed-json.ts';
import { isClockFile } from '#lib/core/nomination-clock/clock-file.ts';
import { isSavedTable } from '#lib/core/open-table/table-kind.ts';
import { isSoundPackFile, MAX_SOUND_PACK_CHARS } from '#lib/core/sound/sound-pack.ts';
import { isTableFile } from '#lib/core/tabletop-simulator/table-file.ts';

/** Every piece of a table is in its file, scripts and all: the largest mod tried was 11 MB. */
export const MAX_IMPORT_SIZE = 64_000_000;
/** The largest kind that isn't a table, with room for a file laid out over many lines. */
const MAX_PACK_SIZE = 2 * MAX_SOUND_PACK_CHARS;
/** Every character with its good and evil pictures inside came to 1.2 MB. */
const MAX_SCRIPT_SIZE = 2_000_000;
/** Any file may be this large, so only a larger one is looked into. */
const MAX_ANY_SIZE = 1_000_000;

/** Whether a file is too large for what it holds. `size` is in bytes or characters. */
export function tooLargeToImport(text: string, size = text.length): boolean {
	if (size <= MAX_ANY_SIZE) return false;
	if (size > MAX_IMPORT_SIZE) return true;
	const json = parseRelaxed(text);
	// A table may have its pictures inside (kept-pictures.ts).
	if (isTableFile(json) || isSavedTable(json)) return false;
	// Their own readers say how large each of these may be.
	if (isArtPackFile(json) || isClockFile(json) || isSoundPackFile(json)) {
		return size > MAX_PACK_SIZE;
	}
	return !Array.isArray(json) || size > MAX_SCRIPT_SIZE;
}
