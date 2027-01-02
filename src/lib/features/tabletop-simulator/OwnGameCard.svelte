<script lang="ts">
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import StageArt from '#lib/ui/icons/StageArt.svelte';
	import type { OwnGame } from './games-folder.svelte.ts';

	/** A game in Tabletop Simulator's folder, with the picture Steam put beside it. */
	let { game, disabled, onopen }: { game: OwnGame; disabled: boolean; onopen: () => void } =
		$props();
	let picture = $state<string>();

	$effect(() => {
		let gone = false;
		let url: string | undefined;
		game
			.picture?.()
			.then((file) => {
				if (!gone) picture = url = URL.createObjectURL(file);
			})
			// Gone since the folder was listed: the icon stands in.
			.catch(() => undefined);
		return () => {
			gone = true;
			picture = undefined;
			if (url) URL.revokeObjectURL(url);
		};
	});
</script>

<li>
	<button type="button" {disabled} onclick={onopen}>
		<span class="picture">
			{#if picture}
				<img
					src={picture}
					alt=""
					loading="lazy"
					decoding="async"
					draggable="false"
					onerror={() => (picture = undefined)}
				/>
			{:else}<StageArt icon="random" />{/if}
		</span>
		<span class="text">
			<span class="name">{game.name}</span>
			<span class="line"
				>{t('table-import.get.updated', {
					date: intl.date(game.updated, { dateStyle: 'medium' })
				})}</span
			>
		</span>
	</button>
</li>

<style>
	/* Someone may have hundreds: one off the screen is not drawn. */
	li {
		min-width: 0;
		content-visibility: auto;
		contain-intrinsic-size: auto 12rem;
	}
	button {
		display: grid;
		width: 100%;
		padding: 0;
		overflow: hidden;
		border: var(--control-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: var(--on-surface);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	button:focus-visible {
		outline-offset: calc(-0.2 * var(--u));
	}
	@media (hover: hover) and (pointer: fine) {
		button:hover {
			border-color: var(--heading);
		}
	}
	.picture {
		display: block;
		aspect-ratio: 16 / 9;
		background: var(--artwork-ground);
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.text {
		display: grid;
		min-width: 0;
		padding: var(--space-2) var(--space-3);
	}
	.name,
	.line {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name {
		font-weight: 600;
	}
	.line {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
