/**
 * The dice sets in this device's Library (plan M249; Trevor, 2027-01-01: "Allow users to create
 * dice sets as well"), and the dice this person sees: the set they chose in Theme > Dice, or what
 * they put together there themselves. The app's dice, in any game, are drawn from
 * `myDice.design`.
 */
import {
	DICE_SET_FORMAT,
	DICE_SET_KIND,
	type DiceDesign,
	type DicePictures,
	type DiceSetFile
} from '#lib/core/dice-sets/dice-set-file.ts';
import { PLAYING_CARD } from '#lib/core/open-table/piece-colours.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { diceSetFiles, OWN_DICE, ownDiceFiles } from './dice-set-store.ts';

const byName = (a: DiceSetFile, b: DiceSetFile) => a.name.localeCompare(b.name);

class DiceSets {
	/** Every set on this device, by name; empty until first read. */
	list = $state.raw<DiceSetFile[]>([]);
	#loading: Promise<void> | undefined;

	/** Reads the sets on this device, once; later calls wait for the same read. */
	load(): Promise<void> {
		this.#loading ??= diceSetFiles
			.readAll()
			.then((sets) => {
				this.list = sets;
			})
			.catch(() => {
				// IndexedDB blocked (some private windows): none.
				this.#loading = undefined;
			});
		return this.#loading;
	}

	get(id: string): DiceSetFile | undefined {
		return this.list.find((set) => set.id === id);
	}

	/** Adds a set, or replaces the one with its id. */
	async add(set: DiceSetFile): Promise<void> {
		await this.load();
		await diceSetFiles.write(set);
		this.list = [...this.list.filter(({ id }) => id !== set.id), set].sort(byName);
	}

	/** Takes a set away; someone whose dice it was has their own again. */
	async remove(id: string): Promise<void> {
		await diceSetFiles.remove(id);
		this.list = this.list.filter((set) => set.id !== id);
		if (preferences.current.diceSet === id) preferences.update({ diceSet: '' });
	}
}

export const diceSets = new DiceSets();

/** What the picker for the numbers' colour starts at, while each look has its own. */
export const DEFAULT_NUMBERS = PLAYING_CARD.card;

/** A design being made, whose pictures can be kept but not shown. */
export interface DiceDraft extends DiceDesign {
	pictured: boolean;
}

/** What a draft looks like now. */
export const designOf = ({ look, colour, numbers, sides, pictured }: DiceDraft): DiceDesign => ({
	look,
	...(colour && { colour }),
	...(numbers && { numbers }),
	...(pictured && sides && Object.keys(sides).length > 0 && { sides })
});

class MyDice {
	#pictures = $state.raw<DicePictures>({});
	#loading: Promise<void> | undefined;

	load(): Promise<void> {
		void diceSets.load();
		this.#loading ??= ownDiceFiles
			.readAll()
			.then(([own]) => {
				this.#pictures = own?.sides ?? {};
			})
			.catch(() => {
				this.#loading = undefined;
			});
		return this.#loading;
	}

	/** The Library's set in use; undefined for this person's own, or for one that is gone. */
	readonly set = $derived.by(() => {
		const { diceSet } = preferences.current;
		return diceSet ? diceSets.get(diceSet) : undefined;
	});

	/** What this person put together themselves. */
	readonly own = $derived.by((): DiceDraft => {
		const { diceLook, diceColour, diceNumbers, dicePictures } = preferences.current;
		return {
			look: diceLook,
			...(diceColour && { colour: diceColour }),
			...(diceNumbers && { numbers: diceNumbers }),
			sides: this.#pictures,
			pictured: dicePictures
		};
	});

	/** How every die this person sees is drawn. */
	readonly design = $derived<DiceDesign>(this.set ?? designOf(this.own));

	/** Changes this person's own; rejects when its pictures can't be kept on this device. */
	async change(draft: DiceDraft): Promise<void> {
		const { look, colour = '', numbers = '', sides = {}, pictured } = draft;
		preferences.update({
			diceLook: look,
			diceColour: colour,
			diceNumbers: numbers,
			dicePictures: pictured
		});
		if (sides === this.#pictures) return;
		this.#pictures = sides;
		await ownDiceFiles.write({
			kind: DICE_SET_KIND,
			format: DICE_SET_FORMAT,
			id: OWN_DICE,
			name: OWN_DICE,
			look: 'plain',
			sides
		});
	}

	/** The account's own pictures came to this device, or went. */
	async add(file: DiceSetFile): Promise<void> {
		await ownDiceFiles.write(file);
		this.#pictures = file.sides ?? {};
	}
	async remove(): Promise<void> {
		await ownDiceFiles.remove(OWN_DICE);
		this.#pictures = {};
	}
}

export const myDice = new MyDice();
