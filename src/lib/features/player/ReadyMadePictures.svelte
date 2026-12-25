<script lang="ts">
	import {
		FIRST_READY_MADE_COLOUR,
		isReadyMadeColour,
		READY_MADE_COLOURS,
		READY_MADE_PICTURES,
		readyMadeSvg,
		type ReadyMadePicture
	} from '#lib/core/avatars/ready-made.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ColourSwatches from '#lib/ui/primitives/ColourSwatches.svelte';
	import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';

	/**
	 * The ready-made profile pictures (core/avatars/ready-made.ts): a row of colours over the
	 * icons (Trevor, 2026-12-24, picked "A: colour row, one press"). A colour repaints every
	 * icon, and one tap on an icon still takes it and closes. The colour is remembered on this
	 * device. The drawings load the first time this opens; the discs hold their places meanwhile.
	 */
	interface Props {
		open: boolean;
		/** The picked picture, as an SVG. */
		onPick: (svg: string) => void;
	}
	let { open = $bindable(), onPick }: Props = $props();

	const COLOUR_KEY = 'grim-games:ready-made-colour:v1';
	const stored = readStoredText(COLOUR_KEY);
	let colour = $state(isReadyMadeColour(stored) ? stored : FIRST_READY_MADE_COLOUR);
	const swatches = $derived(
		READY_MADE_COLOURS.map(({ id, hex }) => ({
			value: hex,
			label: t(`player.pictureColour.${id}`),
			colour: hex
		}))
	);
	/** A preset, or any colour from the device's own picker. */
	function paint(picked: string | undefined) {
		const next = picked?.toLowerCase();
		if (!isReadyMadeColour(next)) return;
		colour = next;
		writeStoredText(COLOUR_KEY, next);
	}

	let drawings = $state.raw<Record<ReadyMadePicture, string>>();
	const load = async () =>
		(drawings ??= (await import('#lib/ui/icons/generated/ready-made.ts')).default);
	$effect(() => {
		if (open) void load();
	});

	/** A tap before the drawings are in waits for them, rather than doing nothing. */
	async function pick(index: number) {
		const drawn = await load();
		onPick(readyMadeSvg(colour, drawn[READY_MADE_PICTURES[index]]));
		open = false;
	}
</script>

<BottomSheet bind:open title={t('player.pictureReadyTitle')}>
	<div class="colours">
		<ColourSwatches
			grid
			label={t('player.pictureColour')}
			customLabel={t('player.pictureColour.custom')}
			value={colour}
			options={swatches}
			onChange={paint}
		/>
	</div>
	<div class="pictures" data-testid="ready-made-pictures">
		{#each READY_MADE_PICTURES as id, i (id)}
			<button
				type="button"
				aria-label={t(`player.pictureReady.${id}`)}
				style:background={colour}
				onclick={() => void pick(i)}
				>{#if drawings}<img
						src="data:image/svg+xml,{encodeURIComponent(readyMadeSvg(colour, drawings[id]))}"
						alt=""
						draggable="false"
					/>{/if}</button
			>
		{/each}
	</div>
</BottomSheet>

<style>
	/* Twelve swatches: two rows of six on a phone, one line where there is room. */
	.colours {
		--swatch-columns: 6;
		padding-block-start: var(--space-2);
	}
	.pictures {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--space-3);
		padding-block: var(--space-2);
	}
	@media (min-width: 40rem) {
		.colours {
			--swatch-columns: 12;
		}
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
