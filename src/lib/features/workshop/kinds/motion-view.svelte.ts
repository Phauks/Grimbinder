/** A laurel motion's page: the player's own laurel moving with it (Trevor, 2026-12-24). */
import { readMotionFile, type MotionFile } from '#lib/core/frames/index.ts';
import { motionFrame } from '#lib/features/laurels/motion-frame.ts';
import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { fetchItemFile } from '../workshop-api.ts';
import type { KindView } from './kind-view.ts';

export class MotionView implements KindView {
	motion = $state.raw<MotionFile | undefined>();
	readonly icon = 'motion';
	/** The seat it is shown on: this player's own, moving this way. */
	readonly frame = $derived(this.motion && motionFrame(this.motion, playerSettings.current.frame));

	label = () => t('workshop.useAsMotion');
	ready = () => this.motion !== undefined;

	async load(id: string): Promise<void> {
		const read = readMotionFile((await fetchItemFile(id)).file);
		if (read.ok) this.motion = read.motion;
	}

	/** Moves this player's laurel with it, adding it first. */
	async act(ensureAdded: () => Promise<boolean>): Promise<void> {
		const frame = this.frame;
		if (!frame || !(await ensureAdded())) return;
		playerSettings.update({ frame: frame.id });
		toast(t('workshop.usedAsMotion'));
	}
}
