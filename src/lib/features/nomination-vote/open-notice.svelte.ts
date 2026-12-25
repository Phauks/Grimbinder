import type { PlayerView } from '#lib/core/sync/room.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';

type Told = Pick<PlayerView, 'nominate' | 'nominationsClosed'>;

/**
 * Tells a seated player, in a toast, when the Storyteller opens the day's nominations: until then
 * the Nominate button says that they are not open yet. Call once, from a component's setup.
 */
export function watchNominationsOpen(view: () => Told | undefined): void {
	let closed = false;
	$effect(() => {
		const now = view();
		if (!now?.nominate) return void (closed = false);
		// Night falling ends the wait too, but opens nothing: nobody may nominate then.
		if (closed && !now.nominationsClosed && now.nominate.length) toast(t('nomination-vote.opened'));
		closed = !!now.nominationsClosed;
	});
}
