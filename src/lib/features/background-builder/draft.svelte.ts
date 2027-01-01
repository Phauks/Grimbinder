/** The background on the Background builder (M201), kept on this device until it is saved. */
import {
	MAX_BACKGROUND_NAME,
	readBackgroundFile,
	type BackgroundFile
} from '#lib/core/backgrounds/background-file.ts';
import { EXAMPLE_BACKGROUND } from '#lib/core/backgrounds/example.ts';
import { readLayers, type Layer } from '#lib/core/backgrounds/layers.ts';
import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
import { FileDraft } from '#lib/features/layer-builder/file-draft.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { LayerList } from './layer-list.svelte.ts';

/** What a new background starts from, so there is something to change. */
const START: readonly Layer[] = (() => {
	const read = readLayers(EXAMPLE_BACKGROUND.scene.layers);
	return read.ok ? read.layers : [];
})();

export const backgroundList = new LayerList(START);

export const backgroundDraft = new FileDraft<BackgroundFile, readonly Layer[]>({
	database: 'grim-games-background-builder',
	library: libraryBackgrounds,
	maxName: MAX_BACKGROUND_NAME,
	unnamed: () => t('background-builder.unnamed'),
	start: START,
	now: () => backgroundList.layers,
	show(content) {
		// Whatever state it was left in: a shader half written, or over a limit.
		const read = readLayers(content, true);
		if (read.ok) backgroundList.open(read.layers);
		return read.ok;
	},
	contentOf: ({ scene }) => (scene.kind === 'layers' ? scene.layers : undefined),
	fileOf(head, layers) {
		const read = readBackgroundFile({ ...head, scene: { kind: 'layers', layers } });
		if (!read.ok) throw new Error(`${read.where} ${read.problem}`);
		return read.file;
	},
	ready: () => backgroundList.ready
});
