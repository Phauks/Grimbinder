/** A laurel's page: its wreath, tried on round the player's own avatar (Trevor, 2026-12-18). */
import { readLaurelFile, type FrameId, type LaurelFile } from '#lib/core/frames/index.ts';
import { laurelFrame } from '#lib/features/laurels/laurel-frame.ts';
import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { fetchItemFile } from '../workshop-api.ts';
import type { KindView } from './kind-view.ts';

export class LaurelView implements KindView {
	laurel = $state.raw<LaurelFile | undefined>();
	/** The colour and motion tried here. */
	picked = $state<FrameId>();
	readonly icon = 'laurel';

	label = () => t('workshop.useAsLaurel');
	ready = () => this.laurel !== undefined;

	async load(id: string): Promise<void> {
		const read = readLaurelFile((await fetchItemFile(id)).file);
		if (read.ok) this.laurel = read.laurel;
	}

	/** Makes it this player's laurel, in the colour and motion tried here, adding it first. */
	async act(ensureAdded: () => Promise<boolean>): Promise<void> {
		const laurel = this.laurel;
		if (!laurel || !(await ensureAdded())) return;
		playerSettings.update({ frame: laurelFrame(laurel, this.picked) });
		toast(t('workshop.usedAsLaurel'));
	}
}
