<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AbilityText from './AbilityText.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { CharacterType } from '#lib/core/data/index.ts';
	import { builderRuleset, gameCharacters } from '#lib/core/data/game-characters.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import CharacterPiece from './CharacterPiece.svelte';
	import { clearShownCharacter } from './character-context.ts';
	import { officialData } from './game-data.svelte.ts';

	/**
	 * Every character of one type in a game, each with its ability (Trevor, 2026-10-20). Opened
	 * from a character's type at the top of its details, starting on that character's own type,
	 * which can be changed here.
	 */
	interface Props {
		open?: boolean;
		game: string;
		type: CharacterType;
	}

	let { open = $bindable(false), game, type: startType }: Props = $props();
	// The badges here open each character's own details, the one it was opened from included.
	clearShownCharacter();

	let type = $state<CharacterType>('townsfolk');
	// Each time it opens, on the type it was opened for.
	$effect(() => {
		if (open) type = startType;
	});

	const types = $derived(builderRuleset(game).types);
	const characters = $derived(
		officialData.current
			? gameCharacters(game, officialData.current)
					.filter((c) => c.type === type)
					.sort((a, b) => a.name.localeCompare(b.name))
			: []
	);
	const title = $derived(types.find((rule) => rule.id === type)?.many ?? '');
</script>

<Dialog bind:open {title} size="full">
	<div class="choices">
		<Select
			label={t('characters.groupType')}
			value={type}
			options={types.map((rule) => ({ value: rule.id, label: rule.one }))}
			onChange={(value) => (type = value)}
		/>
	</div>
	<!-- Each as every list draws a character (Trevor, 2026-11-02). -->
	<ul class="group" aria-label={title} data-testid="character-group">
		{#each characters as character (character.id)}
			<li>
				<CharacterPiece template="row" {character} info>
					{#snippet abilityText()}<AbilityText
							text={character.ability}
							names={[character.name]}
						/>{/snippet}
				</CharacterPiece>
			</li>
		{:else}
			<NoneState as="li" icon="yourCharacter" text={t('none.characters')} />
		{/each}
	</ul>
</Dialog>

<style>
	.choices {
		display: grid;
		padding: var(--space-2) 0 var(--space-3);
		border-bottom: var(--card-border);
	}
	.group {
		display: grid;
		align-content: start;
		gap: var(--space-3);
		margin: var(--space-3) 0 0;
		padding: 0;
		list-style: none;
	}
</style>
