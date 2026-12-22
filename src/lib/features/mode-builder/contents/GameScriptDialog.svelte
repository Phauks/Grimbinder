<script lang="ts">
	import type { CharacterId } from '#lib/core/data/index.ts';
	import type { GameScript } from '#lib/core/modes/index.ts';
	import CharacterPicker from '#lib/features/characters/CharacterPicker.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import type { Designer } from '../designer.svelte.ts';

	/** One of the game's scripts: its name and author, and which of the game's characters it has. */
	interface Props {
		open: boolean;
		designer: Designer;
		/** The script to change; none makes a new one. */
		script?: GameScript;
		onSave: (script: Omit<GameScript, 'id'>) => void;
	}
	let { open = $bindable(), designer, script, onSave }: Props = $props();

	let name = $state('');
	let author = $state('');
	let chosen = $state<CharacterId[]>([]);
	let wasOpen = false;
	$effect(() => {
		if (open && !wasOpen) {
			name = script?.name ?? '';
			author = script?.author ?? '';
			chosen = [...(script?.characters ?? [])];
		}
		wasOpen = open;
	});

	const types = $derived(
		[...designer.types.map((type) => type.id), ...designer.cast.map((c) => c.type)].filter(
			(type, i, all) => all.indexOf(type) === i
		)
	);

	function save() {
		// In the game's own order, however they were ticked.
		const characters = designer.cast.map((c) => c.id).filter((id) => chosen.includes(id));
		onSave({
			name: name.trim(),
			...(author.trim() ? { author: author.trim() } : {}),
			characters
		});
		open = false;
	}
</script>

<Dialog
	bind:open
	title={script ? t('modes.contents.editScript') : t('modes.contents.newScript')}
	size="full"
>
	<div class="fields" data-testid="game-script-form">
		<TextField label={t('modes.contents.scriptName')} bind:value={name} testid="game-script-name" />
		<TextField label={t('modes.contents.scriptAuthor')} bind:value={author} />
	</div>
	<CharacterPicker
		characters={designer.cast}
		{types}
		mode="multi"
		selected={chosen}
		onSelect={(id) =>
			(chosen = chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id])}
		counts
	/>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={save}
			disabled={!name.trim() || chosen.length === 0}
		/>
	{/snippet}
</Dialog>

<style>
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
</style>
