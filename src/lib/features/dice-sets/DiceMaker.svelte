<script lang="ts">
	import { artPackId } from '#lib/core/art/art-pack.ts';
	import {
		DICE_SET_FORMAT,
		DICE_SET_KIND,
		MAX_DICE_SET_NAME,
		readDiceSetFile,
		type DiceSetFile
	} from '#lib/core/dice-sets/dice-set-file.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { designOf, diceSets, type DiceDraft } from './dice-sets.svelte.ts';
	import DicePreview from './DicePreview.svelte';
	import DiceSetFields from './DiceSetFields.svelte';

	/**
	 * Makes a dice set for the Library, or changes one: its name, and the fields of Theme > Dice
	 * beside the dice themselves. Mount it only while open.
	 */
	interface Props {
		open: boolean;
		/** The set to change; a new one when left out. */
		editing?: DiceSetFile;
		/** What a new one starts as: the dice put together in Theme. */
		from?: DiceDraft;
		/** Called with the set's id once it is in the Library. */
		onsaved?: (id: string) => void;
	}
	let { open = $bindable(), editing, from, onsaved }: Props = $props();

	// As it was when the dialog opened: it is mounted afresh for each.
	// svelte-ignore state_referenced_locally
	const start = editing;
	let name = $state(start?.name ?? '');
	// svelte-ignore state_referenced_locally
	let draft = $state.raw<DiceDraft>(
		start ? { ...start, pictured: !!start.sides } : (from ?? { look: 'plain', pictured: false })
	);
	let busy = $state(false);
	const clean = $derived(name.trim().replace(/\s+/g, ' '));
	const design = $derived(designOf(draft));

	async function save() {
		if (!clean || busy) return;
		const id = start?.id ?? artPackId(clean, Math.random().toString(36).slice(2, 6));
		const read = readDiceSetFile({
			author: start?.author,
			about: start?.about,
			...design,
			kind: DICE_SET_KIND,
			format: DICE_SET_FORMAT,
			id,
			name: clean
		});
		if (!read.ok) {
			toast(t(`dice-sets.problem.${read.problem}`, { where: read.where ?? '' }));
			return;
		}
		busy = true;
		try {
			await diceSets.add(read.set);
		} catch {
			// Storage full or blocked: the dialog stays, so nothing made here is lost.
			toast(t('dice-sets.problem.not-saved'));
			return;
		} finally {
			busy = false;
		}
		open = false;
		toast(t('dice-sets.saved', { name: read.set.name }));
		onsaved?.(id);
	}
</script>

<Dialog
	bind:open
	title={editing ? t('dice-sets.edit', { name: editing.name }) : t('dice-sets.new')}
	size="full"
	asideColumn="minmax(0, 1fr)"
>
	{#snippet aside()}<div class="preview"><DicePreview {design} /></div>{/snippet}
	<div class="rows" data-testid="dice-maker">
		<TextField label={t('dice-sets.name')} bind:value={name} maxlength={MAX_DICE_SET_NAME} />
		<DiceSetFields {draft} onchange={(next) => (draft = next)} />
	</div>
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={save} disabled={!clean || busy} />
	{/snippet}
</Dialog>

<style>
	.preview {
		display: grid;
		place-items: center;
		block-size: 100%;
	}
	/* Small enough on a phone that the fields under it are seen too. */
	.preview > :global(*) {
		max-inline-size: 50svh;
	}
	.rows {
		display: grid;
		align-content: start;
	}
</style>
