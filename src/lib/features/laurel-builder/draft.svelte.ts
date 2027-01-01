/** The laurel on the Laurel builder (M245), kept on this device until Save puts it in the Library. */
import { MAX_FRAME_NAME } from '#lib/core/frames/file-head.ts';
import {
	laurelLayersFile,
	layerOfWreath,
	LAUREL_FORMAT,
	LAUREL_KIND,
	readLaurelFile,
	readLaurelParts,
	type LaurelDrawing,
	type LaurelFile
} from '#lib/core/frames/index.ts';
import { FileDraft } from '#lib/features/layer-builder/file-draft.svelte.ts';
import { libraryLaurels } from '#lib/features/laurels/library-laurels.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { LaurelList } from './laurel-list.svelte.ts';
import { START_LAUREL } from './start.ts';

/** A laurel's layers; a wreath by itself is one layer. */
const layersOf = (laurel: LaurelFile): LaurelDrawing =>
	'wreath' in laurel ? { layers: [layerOfWreath(laurel.wreath)], shapes: {} } : laurel;

const START = readStart();
function readStart(): LaurelDrawing {
	const read = readLaurelParts(START_LAUREL.layers, undefined);
	return read.ok ? read.drawing : { layers: [], shapes: {} };
}

export const laurelList = new LaurelList(START);

export const laurelDraft = new FileDraft<LaurelFile, Record<string, unknown>>({
	database: 'grim-games-laurel-builder',
	library: libraryLaurels,
	maxName: MAX_FRAME_NAME,
	unnamed: () => t('laurel-builder.unnamed'),
	start: laurelLayersFile(START),
	now: laurelList.content,
	show(content) {
		const { layers, shapes } = (content ?? {}) as Record<string, unknown>;
		// Whatever state it was left in, over a limit too.
		const read = readLaurelParts(layers, shapes);
		if (read.ok) laurelList.show(read.drawing);
		return read.ok;
	},
	contentOf: (laurel) => laurelLayersFile(layersOf(laurel)),
	fileOf(head, content, old) {
		// What it says of itself, which the builder doesn't change, stays.
		const { author, about } = old ?? {};
		const read = readLaurelFile({
			kind: LAUREL_KIND,
			format: LAUREL_FORMAT,
			...head,
			author,
			about,
			...content
		});
		if (!read.ok) throw new Error(`${read.where} ${read.problem}`);
		return read.laurel;
	},
	ready: () => !laurelList.problem
});
