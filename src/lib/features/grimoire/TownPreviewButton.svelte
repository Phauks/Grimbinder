<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { townPreview } from '#lib/features/room/town-preview.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';

	/**
	 * See as Town on the board's toolbar, while the Storyteller's room is open (Trevor,
	 * 2026-12-18): the way back to the board from the town, also on a phone, where Players is
	 * behind its tab. Beside Script, the other view of what players see (Trevor, 2026-12-23); an
	 * icon at every width, as its words would wrap the bar's others on a tablet.
	 */
</script>

{#if roomHost().code}<IconButton
		icon="publicTown"
		label={t('room.town.see')}
		outlined
		aria-pressed={townPreview.on}
		data-see-as-town
		data-testid="see-as-town"
		onclick={() => townPreview.toggle()}
	/>{/if}
