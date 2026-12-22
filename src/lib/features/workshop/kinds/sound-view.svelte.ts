/** A sound pack's page: its recordings, each played here before downloading. */
import { readSoundPack, type SoundPack } from '#lib/core/sound/sound-pack.ts';
import { PackPlayer } from '#lib/features/sound/pack-player.svelte.ts';
import { soundPacks } from '#lib/features/sound/sound-packs.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { fetchItemFile } from '../workshop-api.ts';
import type { KindView } from './kind-view.ts';

export class SoundView implements KindView {
	sounds = $state.raw<SoundPack | undefined>();
	readonly player = new PackPlayer();
	readonly icon = 'sound';

	label = () => t('workshop.useForMoments');
	ready = () => this.sounds?.sounds.some((s) => s.moment) === true;

	async load(id: string, hidden: boolean): Promise<void> {
		if (hidden) return;
		const read = readSoundPack((await fetchItemFile(id)).file);
		if (!read.ok) return;
		this.sounds = read.pack;
		this.player.measure(read.pack.sounds);
	}

	close() {
		this.player.stop();
	}

	/**
	 * Puts each of the pack's sounds on the moment it names (Trevor picked A, 2026-12-18),
	 * downloading it first.
	 */
	async act(ensureAdded: () => Promise<boolean>): Promise<void> {
		if (!(await ensureAdded())) return;
		await soundPacks.load();
		const pack = soundPacks.pack((this.sounds ?? { id: '' }).id) ?? this.sounds;
		if (!pack) return;
		soundPacks.useForMoments(pack);
		toast(t('workshop.usedForMoments'));
	}
}
