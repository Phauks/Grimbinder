/**
 * The dice sets on this device, and the pictures a person put on their own dice, in IndexedDB.
 * Each is stored as its file text and read back through core's `readDiceSetFile`, so one in another
 * format simply isn't listed.
 */
import {
	diceSetText,
	readDiceSetFile,
	type DiceSetFile
} from '#lib/core/dice-sets/dice-set-file.ts';
import { fileStore } from '#lib/ui/idb-store.ts';

const store = (dbName: string, media: string) =>
	fileStore<DiceSetFile>({
		dbName,
		storeName: 'sets',
		media,
		read: (json, size) => {
			const read = readDiceSetFile(json, size);
			return read.ok ? read.set : undefined;
		},
		text: diceSetText
	});

/** The stored files, for the sets shown here and for the account (library/media-parts.ts). */
export const diceSetFiles = store('grim-games-dice-sets', 'dice');
/** One file of the same format, `OWN_DICE`, whose pictures alone are used. */
export const ownDiceFiles = store('grim-games-own-dice', 'own-dice');
export const OWN_DICE = 'own';
