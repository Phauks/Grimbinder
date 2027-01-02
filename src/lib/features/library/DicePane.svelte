<script lang="ts">
	import { diceSetText, type DiceSetFile } from '#lib/core/dice-sets/dice-set-file.ts';
	import DiceMaker from '#lib/features/dice-sets/DiceMaker.svelte';
	import DicePreview from '#lib/features/dice-sets/DicePreview.svelte';
	import { diceSets } from '#lib/features/dice-sets/dice-sets.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import FilePane from './FilePane.svelte';
	import { entry } from './item-actions.ts';
	import { diceKey } from './library-items.ts';

	/**
	 * A dice set in the Library's pane (plan M249): its author and about, its dice, and Edit,
	 * Download, Publish to the Workshop and Delete. Use these dice picks it, as Theme > Dice does.
	 */
	interface Props {
		open?: boolean;
		set: DiceSetFile;
		inline: boolean;
	}

	let { open = $bindable(false), set, inline }: Props = $props();
	let editing = $state(false);
</script>

<FilePane
	bind:open
	{inline}
	file={set}
	itemKey={diceKey(set.id)}
	testid="library-dice"
	authorLabel={t('dice-sets.author')}
	text={() => diceSetText(set)}
	main={{
		value: 'use',
		label: t('dice-sets.use'),
		icon: 'roll',
		onSelect: () => {
			preferences.update({ diceSet: set.id });
			toast(t('dice-sets.used'));
		}
	}}
	edit={entry('edit', () => (editing = true))}
	publish={{ kind: 'dice-set', file: set }}
	remove={{
		confirm: t('dice-sets.deleteConfirm', { name: set.name }),
		onConfirm: () => void diceSets.remove(set.id)
	}}
>
	<DicePreview design={set} />
</FilePane>

{#if editing}<DiceMaker bind:open={editing} editing={set} />{/if}
