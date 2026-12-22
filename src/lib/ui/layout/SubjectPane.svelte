<script lang="ts" generics="S extends string, V extends string">
	import type { Snippet } from 'svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import type { PaneChoice } from './pane-choice.svelte.ts';

	/**
	 * A game screen's pane (PaneScreen), the same for players and Storytellers (Trevor,
	 * 2026-12-17: "storyteller view seems much better, so we should look into consolidation"):
	 * subjects, each with a smaller rail of its own views under it (Trevor, 2026-11-18: "i like
	 * nav with sub-nav"). Beside the board the subjects are a rail on top; on a phone the bar
	 * along the bottom picks the subject, so only its views show. Each role says which subjects
	 * and views it has, and what each view holds.
	 */
	interface Props {
		/** Whose choice of subject and view this is. */
		choice: PaneChoice<S, V>;
		/** The pane's name, read out for its subjects' rail. */
		label: string;
		/** The subjects this pane has, as the phone's bar names them too. */
		subjects: { value: S; label: string; icon: IconSlot; count?: number; warn?: boolean }[];
		/** A subject's views, in order, each with its name; one with no views shows nothing. */
		views: (subject: S) => { value: V; label: string }[];
		/** The name of a subject's views' rail. */
		viewsLabel: (subject: string) => string;
		/** Over every view, at the top of the pane (the day's counts). */
		head?: Snippet;
		/** A view's contents. */
		panel: Snippet<[V]>;
		testid?: string;
		/** A subject with one view shows it alone, with no rail to pick it from (TableGameScreen). */
		hideLoneRail?: boolean;
	}

	let {
		choice,
		label,
		subjects,
		views,
		viewsLabel,
		head,
		panel,
		testid,
		hideLoneRail = false
	}: Props = $props();

	// A subject this pane hasn't (a spectator's Players): the first in its place, the store
	// keeping its choice.
	const subject = $derived(
		subjects.some((own) => own.value === choice.subject) ? choice.subject : subjects[0]?.value
	);
	function viewIn(subject: S): V | undefined {
		const own = views(subject).map((view) => view.value);
		return own.includes(choice.views[subject]) ? choice.views[subject] : own[0];
	}
</script>

<div class="subject-pane" data-testid={testid}>
	{#if head}<div class="head">{@render head()}</div>{/if}
	{#if choice.beside}
		<Tabs
			bind:value={() => subject, (value) => (choice.subject = value)}
			tabs={subjects}
			{label}
			segmented
		>
			{#snippet panel(subject)}{@render viewsOf(subject)}{/snippet}
		</Tabs>
	{:else if subject}
		<!-- On a phone the bar along the bottom picks the subject (PaneScreen). -->
		{@render viewsOf(subject)}
	{/if}
</div>

{#snippet viewsOf(subject: S)}
	{@const own = views(subject)}
	<div class="subject">
		{#if hideLoneRail && own.length === 1}
			{@render panelOf(own[0].value)}
		{:else}
			<Tabs
				bind:value={() => viewIn(subject), (value) => value && (choice.views[subject] = value)}
				tabs={own}
				label={viewsLabel(subjects.find((s) => s.value === subject)?.label ?? '')}
				segmented="minor"
			>
				{#snippet panel(view)}{@render panelOf(view)}{/snippet}
			</Tabs>
		{/if}
	</div>
{/snippet}

{#snippet panelOf(view: V)}{@render panel(view)}{/snippet}

<style>
	/* The tabs fill the pane, so a long view scrolls on its own. */
	.subject-pane {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
	}
	.head {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--space-1);
		/* Out to the bands' edge below, as the tab track (--band-reach). */
		margin: 0 calc(var(--pane-gutter, 0rem) - var(--band-reach)) var(--space-2);
	}
	.head > :global(*) {
		flex: 1;
		min-width: 0;
	}
	/* --pane-gutter: the pane's side inset, given by where it sits, inside each scroll box. */
	.subject-pane :global([data-scope='tabs'][data-part='root'] > :has(> [data-part='list'])) {
		margin-inline: calc(var(--pane-gutter, 0rem) - var(--band-reach));
	}
	.subject-pane > :global([data-scope='tabs'][data-part='root']),
	.subject > :global([data-scope='tabs'][data-part='root']) {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
	.subject-pane :global([data-scope='tabs'][data-part='content']:not([hidden])) {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
		padding-top: var(--space-2);
	}
	.subject {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
</style>
