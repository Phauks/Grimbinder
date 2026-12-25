<script lang="ts">
	import {
		clashes,
		GAME_MODES,
		STANDARD,
		type Clash,
		type GameMode,
		type SpecialRule
	} from '#lib/core/modes/index.ts';
	import { customModes } from '#lib/features/modes/custom-modes.svelte.ts';
	import { customRules } from '#lib/features/modes/custom-rules.svelte.ts';
	import { modeFileText } from '#lib/features/modes/mode-share.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import OpenSavedDialog from '#lib/ui/builder/OpenSavedDialog.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { HeldPick } from '../designer.svelte.ts';
	import type { PieceProps } from '../designer-pieces.ts';
	import { stepsOfPart, STEPS } from '../steps/steps.ts';
	import { partsSet } from '../flow-notes.ts';
	import ContentCard from './ContentCard.svelte';

	/**
	 * The game modes and special rules a game comes with (Trevor picked B, 2026-12-22: "Modes and
	 * rules share one section. Try on a card plays it in How it plays"): each made here, on the
	 * designer itself, or taken from the Library. A card names the steps of the game it changes, and
	 * any other of the game's that changes the same rule; New game lists them with the game.
	 */
	let { designer, section, onOpen }: PieceProps = $props();

	const groups = $derived([
		{
			id: 'game-modes',
			title: t('modes.modesList'),
			items: designer.held.filter((h) => h.kind === 'game-mode')
		},
		{
			id: 'special-rules',
			title: t('modes.specialRules'),
			items: designer.held.filter((h) => h.kind === 'special-rule')
		}
	]);

	const picks = $derived(designer.held.flatMap((h) => h.pick ?? []));
	/** The steps a file changes, warned when another of the game's changes the same rule. */
	function lines(item: HeldPick): { id: string; icon: IconSlot; text: string; warn: boolean }[] {
		if (!item.pick) return [];
		const found = clashes(STANDARD, item.pick, picks);
		const names = (hit: (c: Clash) => boolean) =>
			found
				.filter(hit)
				.map((c) => c.with.name)
				.join(', ');
		const shared = found.flatMap((c) => c.parts.map(String));
		const parts = [...new Set([...partsSet(item.pick), ...shared])];
		const sides = item.pick.kind === 'special-rule' ? undefined : item.pick.game?.alignments;
		const game = designer.gameParts.alignments;
		const steps = STEPS.flatMap((step) => {
			const own = parts.filter((part) => stepsOfPart(part, sides, game).includes(step));
			if (!own.length) return [];
			const others = names((c) => c.parts.some((part) => own.includes(String(part))));
			const label = t(`modes.step.${step.id}`);
			return {
				id: step.id,
				icon: others ? ('warning' as const) : step.icon,
				text: others ? t('modes.contents.alsoChanged', { part: label, others }) : label,
				warn: others !== ''
			};
		});
		const listed = names((c) => c.listed);
		if (!listed) return steps;
		const text = t('modes.contents.notWith', { others: listed });
		return [...steps, { id: 'listed', icon: 'warning', text, warn: true }];
	}

	let libraryOpen = $state(false);
	const library = $derived<(GameMode | SpecialRule)[]>([
		...customModes.list,
		...customRules.list,
		...GAME_MODES.filter((m) => m.id !== STANDARD.id)
	]);
	function take(file: GameMode | SpecialRule) {
		libraryOpen = false;
		designer.addHeld(JSON.parse(modeFileText(file)) as Record<string, unknown>);
	}

	let removing = $state.raw<HeldPick>();
	let removeOpen = $state(false);
</script>

<ContentCard
	none={{ icon: 'buildMode', text: t('none.modes') }}
	title={section.label}
	count={designer.held.length}
	path="modesAndRules"
	testid="designer-modes-and-rules"
>
	{#snippet buttons()}
		<Button
			variant="field"
			icon="library"
			data-testid="modes-library"
			onclick={() => (libraryOpen = true)}>{t('modes.contents.library')}</Button
		>
		<Button
			variant="field"
			icon="add"
			data-testid="modes-new"
			onclick={() =>
				onOpen(designer.addHeld({ format: 2, id: '', name: '', sources: [], setup: {} }))}
			>{t('modes.contents.new')}</Button
		>
	{/snippet}
	{#each groups as group (group.id)}
		<h4>{group.title} <CountBadge count={group.items.length} /></h4>
		<ul class="items" data-testid="held-{group.id}">
			{#each group.items as item (item.at)}
				{@const name = item.name || t('common.none')}
				<li class="item" data-testid="held-pick">
					<span class="name">
						{name}
						{#if item.problems > 0}<CountBadge count={item.problems} warn />{/if}
					</span>
					<div class="tools">
						<IconButton
							icon="edit"
							label={t('modes.contents.edit', { name })}
							onclick={() => onOpen(item.at)}
						/>
						<DeleteButton
							label={t('modes.contents.remove', { name })}
							onclick={() => {
								removing = item;
								removeOpen = true;
							}}
						/>
					</div>
					<p class="about">{item.about || t('common.none')}</p>
					<div class="foot">
						<ul class="parts" aria-label={t('modes.contents.changes')}>
							{#each lines(item) as line (line.id)}
								<li class:warn={line.warn}>
									<Icon name={line.icon} />
									<span>{line.text}</span>
								</li>
							{:else}
								<NoneState as="li" icon="changes" text={t('none.changes')} />
							{/each}
						</ul>
						<Chip
							pressed={designer.triedIds.includes(item.id)}
							disabled={!item.pick}
							onclick={() => designer.tryHeld(item.id, !designer.triedIds.includes(item.id))}
							>{t('modes.contents.try')}</Chip
						>
					</div>
				</li>
			{:else}
				<NoneState as="li" icon="buildMode" text={t('none.modes')} />
			{/each}
		</ul>
	{/each}
</ContentCard>

<OpenSavedDialog
	bind:open={libraryOpen}
	title={t('modes.contents.pickMode')}
	items={library}
	key={(m) => `${m.kind ?? 'game-mode'}:${m.id}`}
	onChoose={take}
	search={{
		label: t('modes.builder.search'),
		matches: (m, words) => words.every((w) => m.name.toLocaleLowerCase().includes(w))
	}}
	testid="library-modes"
>
	{#snippet row(m)}
		<span class="pick">
			<span>{m.name}</span>
			<span class="muted">{t(`modes.builder.makes.${m.kind ?? 'game-mode'}`)}</span>
		</span>
	{/snippet}
</OpenSavedDialog>

<ConfirmDialog
	bind:open={removeOpen}
	title={t('modes.contents.removeTitle', { name: removing?.name || t('common.none') })}
	danger
	onConfirm={() => removing && designer.removeHeld(removing.at)}
>
	<p>{t('modes.contents.removeOther')}</p>
</ConfirmDialog>

<style>
	.items {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
		gap: var(--space-3);
	}
	.item {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-rows: auto auto 1fr;
		gap: var(--space-1) var(--space-2);
		padding: var(--space-2) var(--space-3) var(--space-3);
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
	}
	.name {
		align-self: center;
		font-family: var(--font-heading);
		font-size: 1.1rem;
		color: var(--heading);
		overflow-wrap: anywhere;
	}
	.tools {
		display: flex;
	}
	.about,
	.foot {
		grid-column: 1 / -1;
		margin: 0;
	}
	.foot {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-2);
		margin-top: var(--space-1);
	}
	.parts {
		display: flex;
		flex-wrap: wrap;
		align-self: center;
		gap: var(--space-1) var(--space-3);
		min-width: 0;
		color: var(--on-surface-muted);
	}
	.parts li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
	.parts .warn {
		color: var(--evil-text);
	}
	.pick {
		display: grid;
	}
	.muted {
		color: var(--on-surface-muted);
	}
</style>
