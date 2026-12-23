<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { Character, CharacterType } from '#lib/core/data/index.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { isRuleType, typeOrder } from '#lib/core/data/ruleset/ports.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { typeLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { findMode } from './custom-modes.svelte.ts';
	import SetupNav from '#lib/features/setup/SetupNav.svelte';
	import { townGroup } from './town-groups.ts';
	import { townDrawHref, townStep } from './town-setup.ts';

	/**
	 * Both towns' characters side by side once every bag is built, before anyone draws
	 * (Trevor, 2026-10-18: "before requiring bag draw ... show a screen to review the
	 * characters in both scripts"). Each town's Edit goes back to its setup; Draw opens the
	 * draw. Shared by Two Towns and a Boomdandy and Two games at once.
	 */
	interface Props {
		groupId: string;
	}

	let { groupId }: Props = $props();

	const group = $derived(townGroup(groupId));
	const mode = $derived(findMode(group?.modeId ?? ''));
	/** The last town's setup, the step before this one. */
	const last = $derived(
		group?.gameIds.length ? townStep(group, group.gameIds.length - 1) : undefined
	);
	let towns = $state.raw<OpenGame[] | undefined>();
	let missing = $state(false);

	$effect(() => {
		const ids = group?.gameIds ?? [];
		let cancelled = false;
		(async () => {
			try {
				const data = await loadOfficialData();
				const opened = await Promise.all(ids.map((id) => OpenGame.open(data, id)));
				if (cancelled) return;
				if (opened.some((g) => !g) || ids.length === 0) missing = true;
				towns = opened.filter((g): g is OpenGame => !!g);
			} catch (e) {
				reportError(e, { area: 'setup' });
			}
		})();
		return () => (cancelled = true);
	});

	/** The characters in a town's bag, as the grimoire will have them, by type. */
	function byType(open: OpenGame): { type: CharacterType; characters: Character[] }[] {
		const characters = Object.values(open.game.bag?.tiles ?? {}).flatMap(
			(tile) => open.characters.get(tile.grimoire) ?? []
		);
		// The game's types a bag can hold, in its order: every type but its rules (Fabled, Loric).
		const ruleset = rulesetOf(open.game.script);
		const types = typeOrder(ruleset).filter((type) => !isRuleType(ruleset, type));
		return types
			.map((type) => ({
				type,
				characters: characters.filter((c) => c.type === type)
			}))
			.filter((g) => g.characters.length > 0);
	}

	const ready = $derived(!!towns && towns.length > 0 && towns.every((o) => o.game.bag));
</script>

<Page title={t('modes.towns.reviewTitle')}>
	{#if !group || missing}
		<p role="alert">{t('modes.towns.missing')}</p>
	{/if}

	{#if towns}
		<ol class="towns">
			{#each towns as open, i (open.game.gameId)}
				{@const groups = byType(open)}
				<li class="town" data-testid="review-town">
					<div class="head">
						<h2>
							{t('modes.towns.townScript', {
								number: i + 1,
								script: open.game.script.meta?.name ?? t('common.none')
							})}
						</h2>
						<Button
							icon="edit"
							onclick={() =>
								void goto(resolve('/game/[gameId]/setup', { gameId: open.game.gameId }))}
						>
							{t('modes.towns.edit', { number: i + 1 })}
						</Button>
					</div>
					{#if groups.length === 0}
						<NoneState icon="yourCharacter" text={t('none.characters')} />
					{/if}
					{#each groups as g (g.type)}
						<div class="type">
							<span class="muted">{typeLabel(g.type)}</span>
							<ul class="characters">
								{#each g.characters as c, j (c.id + j)}
									<li><CharacterPiece template="badge" characterId={c.id} character={c} /></li>
								{/each}
							</ul>
						</div>
					{/each}
				</li>
			{/each}
		</ol>
	{/if}
	{#if group && last}
		<SetupNav backHref={last.href} backLabel={last.label}>
			{#snippet next()}
				<Button
					variant="accent"
					icon="bag"
					disabled={!ready}
					onclick={() => void goto(townDrawHref(group, mode))}
				>
					{t('modes.towns.reviewDraw')}
				</Button>
			{/snippet}
		</SetupNav>
	{/if}
</Page>

<style>
	h2,
	p {
		margin: 0;
	}
	h2 {
		font-size: 1.1rem;
	}
	.towns {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(calc(16 * var(--u)), 1fr));
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.town {
		display: grid;
		align-content: start;
		gap: var(--space-2);
		padding: var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-sm);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.type {
		display: grid;
		gap: var(--space-1);
	}
	.characters {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.muted {
		color: var(--on-surface-muted);
	}
</style>
