<!--
	The Bluffs step (Trevor, 2026-12-22: "Steps"): the sets on top, then the good characters to
	tap. A set that isn't the Demon's may hold characters in play, so those say so.
-->
<script lang="ts">
	import type { CharacterId } from '#lib/core/data/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BluffSetList from './BluffSetList.svelte';
	import CharacterChoice from './CharacterChoice.svelte';
	import SelectionList from './SelectionList.svelte';
	import type { BluffSets } from './bluff-sets.svelte.ts';

	interface Props {
		bluffs: BluffSets;
		/** The characters chosen for the bag. */
		chosen: readonly CharacterId[];
	}

	let { bluffs, chosen }: Props = $props();
	let query = $state('');
	const selected = $derived(bluffs.sets[bluffs.at]?.bluffs.map((c) => c.id) ?? []);
	const demons = $derived(bluffs.sets[0]?.bluffs.map((c) => c.id) ?? []);
	function note(id: CharacterId): string | undefined {
		if (chosen.includes(id)) return t('bluffs.inPlay');
		return bluffs.at > 0 && demons.includes(id) ? t('bluffs.inDemonSet') : undefined;
	}
</script>

<!-- One box, so the characters sit right under the search as on the Characters step. -->
<div>
	<SelectionList
		characters={bluffs.choices}
		{selected}
		bind:query
		collapsibleKey="setup-bluffs"
		surface="page"
		types={['townsfolk', 'outsider']}
		onSelect={(id) => bluffs.toggle(id)}
	>
		{#snippet head()}<BluffSetList {bluffs} {chosen} />{/snippet}
		{#snippet item(character)}
			<CharacterChoice
				{character}
				copies={selected.includes(character.id) ? 1 : 0}
				note={note(character.id)}
				onToggle={() => bluffs.toggle(character.id)}
			/>
		{/snippet}
	</SelectionList>
</div>
