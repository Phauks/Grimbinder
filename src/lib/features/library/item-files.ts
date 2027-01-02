/**
 * The file Download saves for a Library item kept in its own store (everything but scripts,
 * whose file is their listing's): a character's script entry, a collection in the Library's
 * collections format, a mode or rule file, an art pack, an achievements set, a laurel, a laurel motion, an info
 * token set, a theme, a nomination clock, a dice set, a sound pack, a background, a connector or a collection
 * of Workshop items.
 */
import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';
import { achievementsAt, achievementsItems, achievementsJson } from './achievement-items.ts';
import { artAt, artItems, artJson } from './art-items.ts';
import { motionFile } from '#lib/core/frames/index.ts';
import { laurelAt, laurelItems, laurelJson } from './laurel-items.ts';
import { motionAt, motionItems } from './motion-items.ts';
import { backgroundAt, backgroundItems } from './background-items.ts';
import { bundleAt, bundleItems, bundleJson } from './bundle-items.ts';
import { cardSetAt, cardSetItems, cardSetJson } from './card-set-items.ts';
import { clockAt, clockItems, clockJson } from './clock-items.ts';
import { diceAt, diceItems, diceJson } from './dice-items.ts';
import { connectorAt, connectorItems } from './connector-items.ts';
import { converterAt, converterItems } from './converter-items.ts';
import { emptyCollections } from './library-collections.ts';
import { characterCollections } from './library-collections.svelte.ts';
import { characterKey, collectionKey } from './library-items.ts';
import { soundAt, soundItems } from './sound-items.ts';
import { dataAt, dataItems } from './data-items.ts';
import { tableAt, tableItems } from './table-items.ts';
import { themeAt, themeItems, themeJson } from './theme-items.ts';
import { modeAt, modeItems, modeJson } from './mode-items.ts';

export {
	achievementsAt,
	artAt,
	backgroundAt,
	bundleAt,
	cardSetAt,
	clockAt,
	diceAt,
	connectorAt,
	converterAt,
	laurelAt,
	modeAt,
	motionAt,
	soundAt,
	dataAt,
	tableAt,
	themeAt
};

/** Whether `key` names an item one of these stores holds here. */
export const storeItemAt = (key: string | undefined): boolean =>
	!!(
		modeAt(key) ||
		artAt(key) ||
		achievementsAt(key) ||
		laurelAt(key) ||
		motionAt(key) ||
		cardSetAt(key) ||
		themeAt(key) ||
		clockAt(key) ||
		tableAt(key) ||
		diceAt(key) ||
		soundAt(key) ||
		dataAt(key) ||
		backgroundAt(key) ||
		connectorAt(key) ||
		converterAt(key) ||
		bundleAt(key)
	);

/**
 * The games, game modes, special rules, art packs, achievements sets, laurels, info token sets,
 * themes, nomination clocks, dice sets, sound packs, data packs, backgrounds, connectors and collections on this device, as Library items.
 */
export const storeItems = () => [
	...modeItems(),
	...artItems(),
	...achievementsItems(),
	...laurelItems(),
	...motionItems(),
	...cardSetItems(),
	...themeItems(),
	...clockItems(),
	...tableItems(),
	...diceItems(),
	...soundItems(),
	...dataItems(),
	...backgroundItems(),
	...connectorItems(),
	...converterItems(),
	...bundleItems()
];

/** The file for the item at `key`, or undefined when it isn't one of these (or is gone). */
export function itemJson(key: string): unknown {
	const saved = savedCharacters.list.find((s) => characterKey(s.savedId) === key);
	if (saved) return saved.entry;
	const collection = characterCollections.list.find((c) => collectionKey(c.id) === key);
	if (collection) return { ...emptyCollections(), collections: [collection] };
	const mode = modeAt(key);
	if (mode) return modeJson(mode);
	const pack = artAt(key);
	if (pack) return artJson(pack);
	const set = achievementsAt(key);
	if (set) return achievementsJson(set);
	const laurel = laurelAt(key);
	if (laurel) return laurelJson(laurel);
	const motion = motionAt(key);
	if (motion) return motionFile(motion);
	const bundle = bundleAt(key);
	if (bundle) return bundleJson(bundle);
	const theme = themeAt(key);
	if (theme) return themeJson(theme);
	const clock = clockAt(key);
	if (clock) return clockJson(clock);
	const dice = diceAt(key);
	if (dice) return diceJson(dice);
	const other =
		tableAt(key) ??
		soundAt(key) ??
		dataAt(key) ??
		backgroundAt(key) ??
		connectorAt(key)?.file ??
		converterAt(key);
	if (other) return other;
	const cards = cardSetAt(key);
	return cards && cardSetJson(cards.set);
}
