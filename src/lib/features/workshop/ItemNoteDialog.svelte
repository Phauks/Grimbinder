<script lang="ts">
	import { MAX_ITEM_NOTE } from '#lib/core/workshop/bundle-file.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { bundles } from './bundles.svelte.ts';

	/**
	 * Writes the note on one item of the user's own collection, and says who reads it (Trevor,
	 * 2026-12-25: "Allow public or private notes", then "A: One note, you say who reads it").
	 */
	interface Props {
		open: boolean;
		/** The collection's id. */
		bundle: string;
		/** The item: its id, or a script's link, and its name. */
		on: { key: string; name: string };
	}
	let { open = $bindable(), bundle, on }: Props = $props();

	let text = $state('');
	let who = $state<'everyone' | 'onlyYou'>('everyone');
	$effect(() => {
		if (!open) return;
		const note = bundles.note(bundle, on.key);
		text = note?.text ?? '';
		who = note?.onlyYou ? 'onlyYou' : 'everyone';
	});

	const readers = ['everyone', 'onlyYou'] as const;

	function save() {
		bundles.setNote(bundle, on.key, { text, onlyYou: who === 'onlyYou' });
		open = false;
	}
</script>

<Dialog bind:open title={t('workshop.note.title', { name: on.name })}>
	<div class="form">
		<TextField
			label={t('workshop.note.text')}
			bind:value={text}
			multiline
			rows={4}
			maxlength={MAX_ITEM_NOTE}
			placeholder={t('workshop.note.hint')}
		/>
		<!-- eslint-disable-next-line grim/dropdown-choice -- as in the mockup Trevor picked (2026-12-25) -->
		<ChoiceGroup
			label={t('workshop.note.who')}
			layout="joined"
			value={who}
			options={readers.map((value) => ({ value, label: t(`workshop.note.${value}`) }))}
			onChange={(next) => (who = next)}
		/>
		<!-- Both lines keep their place, so the choice moves nothing. -->
		<div class="means">
			{#each readers as reader (reader)}
				<p class:away={reader !== who}>{t(`workshop.note.${reader}Means`)}</p>
			{/each}
		</div>
	</div>
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={save} />
	{/snippet}
</Dialog>

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
	.means {
		display: grid;
		color: var(--on-surface-muted);
	}
	.means p {
		grid-area: 1 / 1;
		margin: 0;
	}
	.away {
		visibility: hidden;
	}
</style>
