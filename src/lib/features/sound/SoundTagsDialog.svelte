<script lang="ts">
	import type { PackSound } from '#lib/core/sound/sound-pack.ts';
	import type { SoundTag } from '#lib/core/sound/sound-tags.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import SoundTagChips from './SoundTagChips.svelte';

	/** The tags of each recording in one row of the pack editor; nothing changes until Confirm. */
	interface Props {
		open?: boolean;
		sounds: readonly PackSound[];
		onConfirm: (tags: ReadonlyMap<string, SoundTag[]>) => void;
	}
	let { open = $bindable(false), sounds, onConfirm }: Props = $props();

	let changed = $state.raw<Readonly<Record<string, SoundTag[]>>>({});
	$effect(() => {
		if (open) changed = {};
	});

	function confirm() {
		const entries = Object.entries(changed);
		if (entries.length) onConfirm(new Map(entries));
		open = false;
	}
</script>

<Dialog bind:open title={t('settings.packEditor.tagsTitle')}>
	{#each sounds as sound (sound.id)}
		<h3>{sound.name}</h3>
		<SoundTagChips
			chosen={changed[sound.id] ?? sound.tags ?? []}
			label={sound.name}
			onChange={(tags) => (changed = { ...changed, [sound.id]: tags })}
		/>
	{/each}
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={confirm} />
	{/snippet}
</Dialog>

<style>
	h3 {
		margin: var(--space-3) 0 0;
		font-size: 1rem;
		color: var(--heading);
		overflow-wrap: anywhere;
	}
</style>
