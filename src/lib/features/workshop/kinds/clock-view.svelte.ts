/** A nomination clock's page: the clock at work, and Use on the board (Trevor, 2026-12-22). */
import { readClockFile, type ClockFile } from '#lib/core/nomination-clock/clock-file.ts';
import { boardLooks } from '#lib/features/board/board-looks.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { fetchItemFile } from '../workshop-api.ts';
import type { KindView } from './kind-view.ts';

export class ClockView implements KindView {
	clock = $state.raw<ClockFile | undefined>();
	readonly icon = 'vote';

	label = () => t('workshop.useOnBoard');
	ready = () => this.clock !== undefined;

	async load(id: string, hidden: boolean): Promise<void> {
		// Its pictures are what a hidden item may have been hidden for.
		if (hidden) return;
		const read = readClockFile((await fetchItemFile(id)).file);
		if (read.ok) this.clock = read.clock;
	}

	/** Shows it on this device's boards, adding it to the Library first. */
	async act(ensureAdded: () => Promise<boolean>): Promise<void> {
		const clock = this.clock;
		if (!clock || !(await ensureAdded())) return;
		boardLooks.update({ clock: clock.id });
		toast(t('workshop.usedAsClock'));
	}
}
