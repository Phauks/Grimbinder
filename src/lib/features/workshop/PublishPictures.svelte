<script lang="ts">
	import { MAX_PICTURES } from '#lib/core/workshop/workshop-pictures.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PictureTile from '#lib/ui/primitives/PictureTile.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { choosePicture, type ChosenPicture, type ChosenPictures } from './item-pictures.ts';

	/**
	 * The logo and the pictures an item is published with, apart from each other (Trevor,
	 * 2026-12-24, mockups-15 B).
	 */
	interface Props {
		chosen: ChosenPictures;
		/** Pictures are being read, so Publish waits. */
		reading: boolean;
	}
	let { chosen = $bindable(), reading = $bindable() }: Props = $props();

	let logoInput = $state<HTMLInputElement>();
	let picturesInput = $state<HTMLInputElement>();

	async function picked(event: Event, as: 'logo' | 'picture') {
		const from = event.currentTarget as HTMLInputElement;
		const files = [...(from.files ?? [])];
		from.value = '';
		reading = true;
		try {
			for (const file of files) {
				const picture = await choosePicture(file, as);
				if (!picture) continue;
				if (as === 'logo') {
					chosen = { ...chosen, logo: picture };
				} else if (
					chosen.pictures.length < MAX_PICTURES &&
					!chosen.pictures.some((other) => other.src === picture.src)
				) {
					chosen = { ...chosen, pictures: [...chosen.pictures, picture] };
				}
			}
		} catch (e) {
			toast(t('workshop.pictures.unread'), errorMessage(e));
		} finally {
			reading = false;
		}
	}
</script>

{#snippet tile(picture: ChosenPicture, name: string, onremove: () => void)}
	<li data-testid="publish-picture">
		<PictureTile
			src={picture.src}
			{name}
			tag={picture.asked
				? t('pictures.waiting')
				: picture.scripts
					? t('workshop.pictures.scripts')
					: undefined}
			add=""
			addText=""
			removeLabel={t('workshop.pictures.remove', { name })}
			disabled={reading}
			onAdd={() => {}}
			onRemove={onremove}
		/>
	</li>
{/snippet}

{#snippet add(label: string, input: HTMLInputElement | undefined)}
	<li>
		<PictureTile
			name=""
			add={label}
			addText={t('workshop.pictures.add')}
			removeLabel=""
			disabled={reading}
			onAdd={() => input?.click()}
			onRemove={() => {}}
		/>
	</li>
{/snippet}

<fieldset>
	<legend>{t('workshop.pictures.logo')}</legend>
	<ul>
		{#if chosen.logo}
			{@render tile(chosen.logo, t('workshop.pictures.logo'), () => {
				chosen = { pictures: chosen.pictures };
			})}
		{:else}
			{@render add(t('workshop.pictures.addLogo'), logoInput)}
		{/if}
	</ul>
	<input
		bind:this={logoInput}
		type="file"
		accept="image/*"
		hidden
		onchange={(event) => void picked(event, 'logo')}
		data-testid="publish-logo-file"
	/>
</fieldset>
<fieldset>
	<legend
		>{t('workshop.pictures.count', { count: chosen.pictures.length, max: MAX_PICTURES })}</legend
	>
	<ul>
		{#each chosen.pictures as picture, i (picture.src)}
			{@render tile(picture, t('workshop.pictures.one', { n: i + 1 }), () => {
				chosen = { ...chosen, pictures: chosen.pictures.filter((other) => other !== picture) };
			})}
		{/each}
		{#if chosen.pictures.length < MAX_PICTURES}
			{@render add(t('workshop.pictures.addPictures'), picturesInput)}
		{/if}
	</ul>
	<input
		bind:this={picturesInput}
		type="file"
		accept="image/*"
		multiple
		hidden
		onchange={(event) => void picked(event, 'picture')}
		data-testid="publish-pictures-file"
	/>
</fieldset>

<style>
	fieldset {
		border: 0;
		margin: 0;
		padding: 0;
		min-width: 0;
	}
	legend {
		padding: 0;
		margin-bottom: var(--space-2);
		color: var(--on-surface-muted);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
