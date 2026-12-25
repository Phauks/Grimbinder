<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { tick } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { ALMANAC_SECTIONS, type AlmanacSection } from '#lib/core/data/character-about.ts';
	import type { Alignment, Character } from '#lib/core/data/index.ts';
	import GlossaryText from '#lib/features/glossary/GlossaryText.svelte';
	import { clearTermHandler } from '#lib/features/glossary/term-handler.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { jinxesFor } from '#lib/core/data/jinxes.ts';
	import CharacterCredit from './CharacterCredit.svelte';
	import CharacterPiece from './CharacterPiece.svelte';
	import { officialData } from './game-data.svelte.ts';
	import ReadAloudButton from '#lib/ui/primitives/ReadAloudButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ContentsLayout, { type ContentsItem } from '#lib/ui/layout/ContentsLayout.svelte';
	import CharacterSummary from './CharacterSummary.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { contextRulesets, provideShownCharacter } from './character-context.ts';
	import { useGameWords } from '#lib/features/reference/game-words.svelte.ts';

	interface Props {
		open?: boolean;
		character: Character;
		/** Its alignment when it isn't the type's own (an evil Townsfolk's icon). */
		alignment?: Alignment;
		/**
		 * Where a homebrew character came from, such as its Homebrew Wiki page (Script builder,
		 * Trevor 2026-10-18), opened by the header's link.
		 */
		sourcePage?: string;
		/** The seat it was opened from (CharacterSummary). */
		seat?: { number: number; alignment?: Alignment };
	}

	let { open = $bindable(false), character, alignment, sourcePage, seat }: Props = $props();
	// Terms here open their popover, even when these details were opened from the Glossary.
	clearTermHandler();
	const rulesets = contextRulesets();
	useGameWords(() => (open && character.game ? rulesets?.(character.game) : undefined));
	// Its own badge in the text draws the eye back to the summary at the top (Trevor, 2026-10-20).
	let summaryEl = $state<HTMLElement>();
	/** The page shown beside or instead of the summary: an almanac section or the jinxes. */
	let pageEl = $state<HTMLElement>();
	let pulse = $state(false);
	provideShownCharacter({
		id: () => character.id,
		focus: async () => {
			// Off for a frame first, so a second tap while it shows starts it again.
			pulse = false;
			await tick();
			void summaryEl?.offsetWidth;
			pulse = true;
			summaryEl?.scrollIntoView({ block: 'nearest' });
		}
	});
	/** Every TPI jinx with this character, not only those on the current script. */
	const jinxes = $derived(
		officialData.current ? jinxesFor(officialData.current.jinxes, character.id) : []
	);
	/** Full screen, to read from across the table (Trevor, 2026-12-24: "to make big"). */
	let fullScreen = $state(false);
	/** The page shown instead of the summary. */
	let selected = $state<AlmanacSection | 'jinxes'>();
	// Back to the Summary whenever the dialog opens again or shows another character.
	$effect(() => {
		void character.id;
		if (!open) selected = undefined;
	});
	/** Its maker's almanac sections that hold something; the art's credit sits under Overview. */
	const sections = $derived(
		ALMANAC_SECTIONS.filter(
			(key) => character.almanac?.[key] || (key === 'overview' && character.credit?.art)
		)
	);
	const items = $derived<ContentsItem[]>([
		{ id: 'summary', label: t('characters.summary'), wideOnly: true },
		...sections.map((id) => ({ id, label: t(`characters.almanac.${id}`) })),
		{ id: 'jinxes', label: t('characters.jinxes'), count: jinxes.length }
	]);
	const shown = $derived(
		selected === 'jinxes' || (selected && sections.includes(selected)) ? selected : undefined
	);
	const current = $derived(shown ?? 'summary');
	function go(id: string) {
		selected = id === 'jinxes' ? id : sections.find((key) => key === id);
	}
</script>

<!-- eslint-disable-next-line grim/names-as-badges -- the character's own details; a badge here would reopen it -->
<Dialog bind:open title={character.name} size="full">
	<!-- Always shown, whichever section is open (Trevor, 2026-10-16). -->
	<div
		class="own"
		bind:this={summaryEl}
		data-testid="own-summary"
		data-pulse={pulse ? '' : undefined}
		onanimationend={(event) => {
			if (event.target === event.currentTarget) pulse = false;
		}}
	>
		<CharacterSummary {character} {alignment} {seat} />
	</div>
	{#if character.credit}<CharacterCredit credit={character.credit} />{/if}
	<ContentsLayout
		label={t('characters.more')}
		{items}
		{current}
		onSelect={go}
		home={shown === undefined}
		backLabel={t('characters.summary')}
		onBack={() => go('summary')}
		hideNav={!officialData.current}
	>
		{#if shown === 'jinxes'}
			<section
				class="text-page"
				bind:this={pageEl}
				data-testid="jinx-section"
				aria-label={t('characters.jinxes')}
			>
				<h3>{t('characters.jinxes')}</h3>
				{#each jinxes as jinx (jinx.characters.join())}
					<!-- The other character as a text-size badge across the section, the jinx indented
					     under it, as on the Reference card (Trevor, 2026-10-16). -->
					<CharacterPiece
						template="entry"
						characterId={jinx.characters.find((id) => id !== character.id) ?? jinx.characters[1]}
					>
						<p class="jinx-text"><GlossaryText text={jinx.reason} /></p>
					</CharacterPiece>
				{:else}
					<NoneState icon="yourCharacter" text={t('none.jinxes')} />
				{/each}
			</section>
		{:else if shown}
			<section
				class="text-page"
				bind:this={pageEl}
				data-testid="almanac-section"
				aria-label={t(`characters.almanac.${shown}`)}
			>
				<h3>{t(`characters.almanac.${shown}`)}</h3>
				<!-- eslint-disable-next-line svelte/require-each-key -- lines of text, never reordered -->
				{#each character.almanac?.[shown]?.split('\n') ?? [] as line}
					<p><GlossaryText text={line} /></p>
				{/each}
				{#if shown === 'overview' && character.credit?.art}
					<p>{t('characters.artCredit', { art: character.credit.art })}</p>
				{/if}
			</section>
		{/if}
	</ContentsLayout>
	<!-- Inside the dialog, so it stays open underneath, as a seat's sheet does. -->
	<LazyDialog
		load={() => import('#lib/features/show/ShowToPlayer.svelte')}
		bind:open={fullScreen}
		characters={[{ character, alignment: seat?.alignment ?? alignment }]}
	/>
	{#snippet headActions()}
		<ReadAloudButton target={shown ? pageEl : summaryEl} subject="{character.id} {current}" />
		<IconButton
			icon="showToPlayer"
			label={t('characters.fullScreen')}
			onclick={() => (fullScreen = true)}
		/>
		{#if sourcePage}
			<IconButton
				icon="wiki"
				label={t('characters.openSourcePage')}
				href={sourcePage}
				rel="noopener noreferrer"
			/>
		{/if}
	{/snippet}
</Dialog>

<style>
	.text-page {
		line-height: calc(1.5 * var(--line-spacing));
	}
	.text-page h3 {
		margin: 0 0 var(--space-2);
		font-size: 1rem;
	}
	.text-page p {
		margin: 0 0 var(--space-2);
	}
	.text-page .jinx-text {
		margin: 0;
	}
	/* A colour flash, not movement, so it shows with animations off too. */
	.own {
		flex: none;
		border-radius: var(--radius-md);
	}
	.own[data-pulse] {
		animation: own-pulse 0.9s ease-out;
	}
	/* Drawn inside the box, so the dialog's edges never clip it (Trevor, 2026-10-24: only the
	   bottom and corners showed). */
	@keyframes own-pulse {
		0%,
		30% {
			background-color: var(--surface-selected);
			box-shadow: inset 0 0 0 calc(0.15 * var(--u)) var(--accent);
		}
		100% {
			background-color: transparent;
			box-shadow: inset 0 0 0 calc(0.15 * var(--u)) transparent;
		}
	}
</style>
