<script lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { iconTeams, type IconFields } from './icon-draft.ts';

	/**
	 * A character's icon in the Character builder's form (Trevor picked the window, 2026-12-24):
	 * how it looks on each team, and the button to the Icon window.
	 */
	interface Props {
		character: Character;
		icon: IconFields;
		ruleset: Ruleset;
		onchange: (icon: IconFields) => void;
	}

	let { character, icon, ruleset, onchange }: Props = $props();
	let open = $state(false);
	const id = $props.id();
	const teams = $derived(iconTeams(character.type, ruleset));
	const looks = $derived(teams.length ? teams.map((team) => team.id) : [undefined]);
</script>

<div class="field" role="group" aria-labelledby={id} data-testid="character-icon">
	<span class="label" {id}>{t('character-builder.icon')}</span>
	<div class="row">
		{#each looks as team, i (i)}
			<span class="coin"
				><CharacterPiece template="icon" {character} alignment={team} label="" /></span
			>
		{/each}
		<Button icon="edit" onclick={() => (open = true)}>{t('character-builder.icon.edit')}</Button>
	</div>
</div>
<LazyDialog
	load={() => import('./IconDialog.svelte')}
	bind:open
	{character}
	{icon}
	{ruleset}
	{onchange}
/>

<style>
	.field {
		display: grid;
		gap: var(--space-1);
	}
	.label {
		color: var(--on-surface-muted);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.row :global(button) {
		flex: 1;
	}
	.coin {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		border-radius: 50%;
		background: var(--token-face);
		--character-icon-size: 72%;
	}
</style>
