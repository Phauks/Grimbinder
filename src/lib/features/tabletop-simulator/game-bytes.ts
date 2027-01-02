/**
 * Reads a Tabletop Simulator game's file: Steam keeps it as BSON, Tabletop Simulator's own folder
 * and its saves as JSON.
 */
import { parseRelaxed } from '#lib/core/data/relaxed-json.ts';
import { BsonError, readBson } from '#lib/core/tabletop-simulator/bson.ts';
import { MAX_IMPORT_SIZE } from '#lib/features/scripts/import-size.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { tableImport } from './table-import.svelte.ts';

/** Why a game can't be brought in, in words for the person. */
export class GameProblem extends Error {}

export const tooLarge = () => new GameProblem(t('table-import.get.tooLarge'));

const BRACE = 0x7b;
/** JSON starts with a brace, after a mark of its encoding or a space or two. */
const isJson = (bytes: Uint8Array) => bytes.subarray(0, 8).includes(BRACE) && bytes[3] !== 0;

function parsed(bytes: Uint8Array): unknown {
	if (isJson(bytes)) return parseRelaxed(new TextDecoder().decode(bytes));
	try {
		return readBson(bytes);
	} catch (e) {
		if (e instanceof BsonError) throw new GameProblem(t('table-import.get.unreadable'));
		throw e;
	}
}

/** Offers the game in these bytes to be sorted or opened on the table. */
export function offerGame(bytes: Uint8Array): void {
	if (bytes.length > MAX_IMPORT_SIZE) throw tooLarge();
	if (!tableImport.offer(parsed(bytes))) throw new GameProblem(t('table-import.nothing'));
}
