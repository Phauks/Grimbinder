<script lang="ts">
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { choosePicture } from '#lib/features/workshop/item-pictures.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PictureTile from '#lib/ui/primitives/PictureTile.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/** The cover picture a scheduled game is given (plan M240), shrunk and checked as chosen. */
	interface Props {
		/** Where the picture shows from; null with none. */
		src: string | null;
		/** It didn't pass the check, and an admin is looking at it. */
		waiting: boolean;
		/** A picture is being read, so Save waits. */
		reading: boolean;
		/** A newly chosen picture as a `data:` address, or null when taken out. */
		onChange: (picture: string | null, asked: boolean) => void;
	}
	let { src, waiting, reading = $bindable(), onChange }: Props = $props();

	let input = $state<HTMLInputElement>();

	async function picked() {
		const file = input?.files?.[0];
		if (input) input.value = '';
		if (!file) return;
		reading = true;
		try {
			const picture = await choosePicture(file, 'picture');
			if (picture) onChange(picture.sent, !!picture.asked);
		} catch (e) {
			toast(t('workshop.pictures.unread'), errorMessage(e));
		} finally {
			reading = false;
		}
	}
</script>

<fieldset data-testid="schedule-cover">
	<legend>{t('schedule.cover')}</legend>
	<div class="box">
		<PictureTile
			src={src ?? undefined}
			name={t('schedule.cover')}
			tag={waiting ? t('pictures.waiting') : undefined}
			add={t('schedule.coverAdd')}
			addText={t('workshop.pictures.add')}
			removeLabel={t('schedule.coverRemove')}
			disabled={reading}
			onAdd={() => input?.click()}
			onRemove={() => onChange(null, false)}
		/>
	</div>
	<input
		bind:this={input}
		type="file"
		accept="image/*"
		hidden
		onchange={picked}
		data-testid="schedule-cover-file"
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
	.box {
		max-inline-size: 16rem;
	}
</style>
