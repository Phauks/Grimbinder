<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { CHARACTER_TYPES } from '#lib/core/data/index.ts';
	import { gameHasType } from '#lib/features/reference/game-words.svelte.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import AddCharactersDialog from '#lib/features/setup/AddCharactersDialog.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { lab } from './lab-store.svelte.ts';
	import type { LabSession } from './lab-session.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';

	/**
	 * The Character Lab's core character, on the left above its row (plan M47, Trevor
	 * 2026-11-05: "Just allow setting what the core one is on the left side, start empty"): the
	 * arrows that swap it, and + to select it.
	 */
	interface Props {
		session: LabSession;
	}

	let { session }: Props = $props();

	const setup = $derived(session.setup);
	const gameOptions = ALL_RULESETS.map((r) => ({ value: r.id, label: r.name }));
	let adding = $state(false);
</script>

<section class="select" aria-label={t('lab.core')} data-testid="lab-select">
	<div class="row">
		<!-- The game the lab tests in, first (Trevor picked A, 2026-12-18: beside the core
		     character, as the builders' Game drop-down comes first). -->
		<div class="game">
			<Select
				label={t('lab.game')}
				hideLabel
				value={session.game}
				options={gameOptions}
				testid="lab-game"
				disabled={session.loading}
				onChange={(game: string) => session.setGame(game)}
			/>
		</div>
		<div class="nav" data-testid="lab-core-nav">
			<IconButton
				icon="back"
				label={t('lab.previousCharacter')}
				disabled={session.loading || !session.core}
				onclick={() => void session.stepCore(-1)}
			/>
			<span class="testing" data-testid="lab-core">
				{#if session.core}<CharacterPiece
						template="badge"
						characterId={session.core}
					/>{:else}<NoneState inline />{/if}
			</span>
			<IconButton
				icon="forward"
				label={t('lab.nextCharacter')}
				disabled={session.loading || !session.core}
				onclick={() => void session.stepCore(1)}
			/>
		</div>
		<IconButton
			icon="add"
			label={t('lab.addTitle')}
			disabled={!session.data}
			onclick={() => (adding = true)}
		/>
	</div>
</section>

{#if session.data}
	{@const data = session.data}
	<AddCharactersDialog
		bind:open={adding}
		title={t('lab.addTitle')}
		types={CHARACTER_TYPES.filter(gameHasType)}
		characters={data.characters}
		selected={session.core ? [session.core] : []}
		jinxCounts
		filter={(c) =>
			(!setup.pickJinxed || !!data.jinxes.byCharacter.get(c.id)?.length) &&
			(!setup.pickSetup || !!c.setup)}
		onToggle={(id) => {
			session.setCore(id === session.core ? undefined : id);
			adding = false;
		}}
	>
		<!-- Quick ways to the characters worth testing (Trevor, 2026-11-04). -->
		<div class="filters">
			<Toggle
				label={t('lab.hasJinxes')}
				checked={setup.pickJinxed}
				onChange={(pickJinxed) => lab.update({ pickJinxed })}
			/>
			<Toggle
				label={t('lab.changesSetup')}
				checked={setup.pickSetup}
				onChange={(pickSetup) => lab.update({ pickSetup })}
			/>
		</div>
	</AddCharactersDialog>
{/if}

<style>
	.select {
		display: grid;
		gap: var(--space-1);
		container: lab-select / inline-size;
	}
	.row {
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.game {
		flex: 0 1 calc(var(--u) * 14);
		min-width: 0;
	}
	.nav {
		flex: 1;
		min-width: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
	}
	.testing {
		display: flex;
		justify-content: center;
		min-width: 0;
		color: var(--on-surface-muted);
	}
	/* A phone's row has no room for the game beside the character: the game takes its own line. */
	@container lab-select (max-width: 36rem) {
		.row {
			flex-wrap: wrap;
		}
		.game {
			flex-basis: 100%;
		}
	}
	.filters {
		display: grid;
		gap: var(--space-1);
	}
</style>
