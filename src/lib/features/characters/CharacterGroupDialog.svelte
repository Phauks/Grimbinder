<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AbilityText from './AbilityText.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import {
		CHARACTER_TYPES,
		GROUP_SOURCES,
		charactersOfGroup,
		type CharacterType,
		type GroupSource
	} from '#lib/core/data/index.ts';
	import { EDITION_LABELS } from '#lib/features/reference/labels.ts';
	import { typeLabel, typePlural } from '#lib/features/reference/game-words.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import CharacterPiece from './CharacterPiece.svelte';
	import { clearShownCharacter } from './character-context.ts';
	import { officialData } from './game-data.svelte.ts';

	/**
	 * Every character of one type from one source script or the Carousel, each with its
	 * ability (Trevor, 2026-10-20). Opened from a character's type and source at the top of its
	 * details, starting on that character's own group; both can be changed here.
	 */
	interface Props {
		open?: boolean;
		source: GroupSource;
		type: CharacterType;
	}

	let { open = $bindable(false), source: startSource, type: startType }: Props = $props();
	// The badges here open each character's own details, the one it was opened from included.
	clearShownCharacter();

	let source = $state<GroupSource>('all');
	let type = $state<CharacterType>('townsfolk');
	// Each time it opens, on the group it was opened for.
	$effect(() => {
		if (open) {
			source = startSource;
			type = startType;
		}
	});

	const sourceLabel = (value: GroupSource) =>
		value === 'all' ? t('characters.allSources') : (EDITION_LABELS[value] ?? value);
	const characters = $derived(
		officialData.current ? charactersOfGroup(officialData.current.characters, source, type) : []
	);
	const title = $derived(
		source === 'all' ? typePlural(type) : `${sourceLabel(source)} ${typePlural(type)}`
	);
</script>

<Dialog bind:open {title} size="full">
	<div class="choices">
		<Select
			label={t('characters.groupSource')}
			value={source}
			options={GROUP_SOURCES.map((value) => ({ value, label: sourceLabel(value) }))}
			onChange={(value) => (source = value)}
		/>
		<Select
			label={t('characters.groupType')}
			value={type}
			options={CHARACTER_TYPES.map((value) => ({ value, label: typeLabel(value) }))}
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
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
		gap: var(--space-2) var(--space-3);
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
