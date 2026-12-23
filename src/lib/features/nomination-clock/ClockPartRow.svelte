<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';

	/**
	 * One picture or sound a clock's maker picks (ClockMaker): what is picked now, Choose, and a
	 * trash can for one the clock can do without. Everything keeps its place while nothing is
	 * picked, so choosing one moves nothing.
	 */
	interface Props {
		label: string;
		description?: string;
		/** Names the part to tests: `clock-<part>-file`. */
		part: string;
		sound?: boolean;
		/** The picture picked, unless `shown` draws what is. */
		picture?: string;
		round?: boolean;
		shown?: Snippet;
		disabled: boolean;
		onpick: (file: File) => void;
		/** Takes it away again; left out for a part every clock has. */
		onremove?: () => void;
		held?: boolean;
	}

	let {
		label,
		description,
		part,
		sound = false,
		picture,
		round = false,
		shown,
		disabled,
		onpick,
		onremove,
		held = !!picture
	}: Props = $props();
	let input = $state<HTMLInputElement>();

	function picked(event: Event) {
		const from = event.currentTarget as HTMLInputElement;
		const file = from.files?.[0];
		from.value = '';
		if (file) onpick(file);
	}
</script>

<SettingRow {label} {description} layout="inline-fit">
	{#snippet control(labelId)}
		<span class="pick">
			{#if onremove}<DeleteButton
					label={t('nomination-clock.remove', { name: label })}
					disabled={disabled || !held}
					onclick={onremove}
				/>{/if}
			<span class="thumb" class:round
				>{#if shown}{@render shown()}{:else if picture}<img src={picture} alt="" />{/if}</span
			>
			<Button icon="uploadFile" aria-describedby={labelId} {disabled} onclick={() => input?.click()}
				>{t('nomination-clock.choose')}</Button
			>
			<input
				bind:this={input}
				type="file"
				accept={sound ? 'audio/*' : 'image/png,image/jpeg,image/webp'}
				hidden
				onchange={picked}
				data-testid="clock-{part}-file"
			/>
		</span>
	{/snippet}
</SettingRow>

<style>
	.pick {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.thumb {
		display: grid;
		grid-template: 100% / 100%;
		flex: none;
		place-items: center;
		inline-size: 4rem;
		block-size: 3rem;
	}
	.thumb img {
		max-inline-size: 100%;
		max-block-size: 100%;
	}
	.thumb.round img {
		block-size: 100%;
		aspect-ratio: 1;
		border-radius: 50%;
		object-fit: cover;
	}
</style>
