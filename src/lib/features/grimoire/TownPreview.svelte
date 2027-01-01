<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { seatWords } from '#lib/core/sync/room-look.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { tableState } from '#lib/features/room/table-state.svelte.ts';
	import { townPreview } from '#lib/features/room/town-preview.svelte.ts';
	import type { BoardPlayerSource } from './board-player-source.ts';

	/**
	 * See as Town (Trevor, 2026-12-18, option A): the town as the room's Public Town displays
	 * draw it, from the same table the room sends them, in the board's place under the toolbar.
	 * The board stays where it was behind it; the toolbar's See as Town brings it back. The
	 * players' board downloads the first time it's shown, so the Storyteller's opens sooner.
	 */
	let { source }: { source: BoardPlayerSource } = $props();

	const town = $derived(
		tableState(roomHost(), source.game, source.characters, source.layout, source.corner)
	);
	const shown = $derived(townPreview.on && !!roomHost().code && !!source.script);
	// A board that closes takes the town with it: the next one opens on the board.
	$effect(() => () => (townPreview.on = false));
</script>

{#if shown && source.script}<section
		class="town"
		aria-label={t('room.town.see')}
		data-testid="town-preview"
	>
		<p class="caption">{t('room.town.previewCaption')}</p>
		<div class="fit">
			{#await import('#lib/features/player/PlayerGrim.svelte') then { default: PlayerGrim }}
				<PlayerGrim
					script={source.script}
					display
					town={{
						seats: town.seats,
						layout: town.layout,
						storytellerName: town.storytellerName,
						storyteller: town.storyteller,
						corner: town.corner,
						block: town.block,
						look: source.look,
						picture: source.picture,
						layers: source.layers,
						roomCode: roomHost().code,
						profiles: seatWords(roomHost().members)
					}}
				/>
			{/await}
		</div>
	</section>{/if}

<style>
	.town {
		position: absolute;
		inset: var(--menu-inset) 0 0;
		z-index: var(--z-raised);
		display: grid;
		grid-template-rows: auto 1fr;
		background: var(--surface);
		border-top: var(--border-width) solid var(--border);
	}
	.caption {
		margin: 0;
		padding-block: var(--space-1);
		font-size: 0.85rem;
		color: var(--on-surface-muted);
		text-align: center;
	}
	.fit {
		min-height: 0;
		overflow: hidden;
		/* The town takes all the room under the caption, as a display's fills its screen. */
		--panel-room: 100%;
		--board-floor: 0rem;
	}
</style>
