<script lang="ts">
	import {
		discColour,
		READY_MADE_PICTURES,
		readyMadeSvg,
		type ReadyMadePicture
	} from '#lib/core/avatars/ready-made.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';

	/**
	 * The ready-made profile pictures (core/avatars/ready-made.ts): one tap picks one and closes.
	 * Their drawings load the first time this opens; the discs hold their places meanwhile.
	 */
	interface Props {
		open: boolean;
		/** The picked picture, as an SVG. */
		onPick: (svg: string) => void;
	}
	let { open = $bindable(), onPick }: Props = $props();

	let drawings = $state.raw<Record<ReadyMadePicture, string>>();
	const load = async () =>
		(drawings ??= (await import('#lib/ui/icons/generated/ready-made.ts')).default);
	$effect(() => {
		if (open) void load();
	});

	/** A tap before the drawings are in waits for them, rather than doing nothing. */
	async function pick(index: number) {
		const drawn = await load();
		onPick(readyMadeSvg(index, drawn[READY_MADE_PICTURES[index]]));
		open = false;
	}
</script>

<BottomSheet bind:open title={t('player.pictureReadyTitle')}>
	<div class="pictures" data-testid="ready-made-pictures">
		{#each READY_MADE_PICTURES as id, i (id)}
			<button
				type="button"
				aria-label={t(`player.pictureReady.${id}`)}
				style:background={discColour(i)}
				onclick={() => void pick(i)}
				>{#if drawings}<img
						src="data:image/svg+xml,{encodeURIComponent(readyMadeSvg(i, drawings[id]))}"
						alt=""
						draggable="false"
					/>{/if}</button
			>
		{/each}
	</div>
</BottomSheet>

<style>
	.pictures {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--space-3);
		padding-block: var(--space-2);
	}
	@media (min-width: 40rem) {
		.pictures {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}
	}
	button {
		aspect-ratio: 1;
		padding: 0;
		overflow: hidden;
		border: 0;
		border-radius: 50%;
		cursor: pointer;
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
