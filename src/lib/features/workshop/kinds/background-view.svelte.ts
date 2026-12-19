/**
 * A background's page (Trevor, 2026-12-18: "if a background is customizable, then we should
 * profer those controls in the store as well"): its scene with its author's settings, then any
 * changed here, which Download and Use on the board keep.
 */
import { readBackgroundFile, type BackgroundScene } from '#lib/core/backgrounds/background-file.ts';
import { saveBackground } from '#lib/features/board/backgrounds.ts';
import { defaultBackground } from '#lib/features/board/default-background.svelte.ts';
import { errorMessage } from '#lib/features/errors/app-error.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { fetchItemFile } from '../workshop-api.ts';
import type { KindView } from './kind-view.ts';

export class BackgroundView implements KindView {
	scene = $state.raw<BackgroundScene | undefined>();
	readonly icon = 'boardSettings';

	label = () => t('workshop.useOnBoard');
	ready = () => this.scene !== undefined;

	async load(id: string, hidden: boolean): Promise<void> {
		if (hidden) return;
		const read = readBackgroundFile((await fetchItemFile(id)).file);
		if (read.ok) this.scene = read.file.scene;
	}

	fileForDownload(file: unknown): unknown {
		return this.scene ? { ...(file as object), scene: this.scene } : file;
	}

	/** Puts the background on every game's board without its own, with the settings shown. */
	async act(ensureAdded: () => Promise<boolean>): Promise<void> {
		const scene = this.scene;
		if (!scene || !(await ensureAdded())) return;
		try {
			await saveBackground('default', scene);
			// Read by synced settings, so the account keeps it too.
			defaultBackground.set(scene);
			toast(t('workshop.usedOnBoard'));
		} catch (e) {
			toast(t('workshop.downloadFailed'), errorMessage(e));
		}
	}
}
