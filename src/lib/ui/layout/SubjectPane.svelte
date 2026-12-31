<script lang="ts" generics="S extends string, V extends string">
	import { untrack, type Snippet } from 'svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import RailTabs from '#lib/ui/primitives/RailTabs.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { PaneChoice } from './pane-choice.svelte.ts';

	/**
	 * A game screen's pane (PaneScreen), the same for players and Storytellers (Trevor,
	 * 2026-12-17: "storyteller view seems much better, so we should look into consolidation"):
	 * subjects, each with views of its own. Beside the board one rail holds every view, a line
	 * between the subjects, so any view is one tap (Trevor, 2026-12-22, "A: one side rail"); on
	 * a phone the bar along the bottom picks the subject and its views are a row of words. Each
	 * role says which subjects and views it has, and what each view holds.
	 */
	interface Props {
		/** Whose choice of subject and view this is. */
		choice: PaneChoice<S, V>;
		/** The pane's name, read out for its rail. */
		label: string;
		/** The subjects this pane has, as the phone's bar names them too. */
		subjects: { value: S; label: string; icon: IconSlot; count?: number; warn?: boolean }[];
		/**
		 * A subject's views, in order; one with no views shows nothing. What waits in a view is
		 * counted on it; on a phone its subject counts it too, in the bar.
		 */
		views: (
			subject: S
		) => { value: V; label: string; icon: IconSlot; count?: number; warn?: boolean }[];
		/** The name of a subject's row of views, on a phone. */
		viewsLabel: (subject: string) => string;
		/** Over every view, at the top of the pane (the day's counts). */
		head?: Snippet;
		/** A view's contents. */
		panel: Snippet<[V]>;
		testid?: string;
		/** On a phone, a subject with one view shows it alone, with no row to pick it from (TableGameScreen). */
		hideLoneRail?: boolean;
		/** One view alone, out of the pane in a panel of its own (PanelLayout), under its name. */
		only?: V;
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
		hideLoneRail = false,
		only
	}: Props = $props();

	// A subject this pane hasn't (a spectator's Players): the first in its place, the store
	// keeping its choice.
	const layout = $derived(choice.layout);
	/** A subject's views still in the pane. */
	const inside = (subject: S) => views(subject).filter((view) => !layout.holds(view.value));
	const subject = $derived.by(() => {
		const has = subjects.filter((own) => inside(own.value).length);
		return has.some((own) => own.value === choice.subject) ? choice.subject : has[0]?.value;
	});
	const whole = $derived(!only);
	$effect.pre(() => {
		if (!whole) return;
		const now = subjects
			.flatMap((own) => views(own.value))
			.filter((view) => layout.movable(view.value))
			.map(({ value, label, icon }) => ({ value, label, icon }));
		untrack(() => layout.offer(now));
	});
	const alone = $derived(only && layout.face(only));
	function viewIn(subject: S): V | undefined {
		const own = inside(subject).map((view) => view.value);
		return own.includes(choice.views[subject]) ? choice.views[subject] : own[0];
	}
</script>

<div
	class="subject-pane"
	data-beside={choice.beside || undefined}
	data-testid={only ? `${testid}-${only}-panel` : testid}
>
	{#if only}
		<header class="name">
			{#if alone}<Icon name={alone.icon} />
				<h2>{alone.label}</h2>{/if}
			<IconButton
				icon="close"
				label={t('room.panels.inside')}
				onclick={() => {
					layout.move(only, { kind: 'inside' });
					choice.turnTo(only);
				}}
			/>
		</header>
		<div class="subject">{@render panel(only)}</div>
	{:else}{@render rail()}{/if}
</div>

{#snippet rail()}
	{#if head}<div class="head">{@render head()}</div>{/if}
	{#if choice.beside && subject}
		<RailTabs
			bind:value={() => viewIn(subject), (value) => value && choice.turnTo(value)}
			groups={subjects.map((own) => inside(own.value)).filter((group) => group.length)}
			{label}
			along={choice.beside === 'side' ? 'left' : 'top'}
			{panel}
		/>
	{:else if subject}
		<!-- On a phone the bar along the bottom picks the subject (PaneScreen). -->
		{@render viewsOf(subject)}
	{/if}
{/snippet}

{#snippet viewsOf(subject: S)}
	{@const own = views(subject)}
	<div class="subject">
		{#if hideLoneRail && own.length === 1}
			{@render panel(own[0].value)}
		{:else}
			<Tabs
				bind:value={() => viewIn(subject), (value) => value && (choice.views[subject] = value)}
				tabs={own.map(({ value, label, count, warn }) => ({ value, label, count, warn }))}
				label={viewsLabel(subjects.find((s) => s.value === subject)?.label ?? '')}
				dense
				{panel}
			/>
		{/if}
	</div>
{/snippet}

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
		/* Out to the bands' edge below, as the rail and the row of tabs (--band-reach). */
		margin: 0 calc(var(--pane-gutter, 0rem) - var(--band-reach)) var(--space-2);
	}
	/* A panel's own name, over its view (plan M225). */
	.name {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-1);
		padding-inline: var(--pane-gutter, 0rem) var(--space-1);
		color: var(--heading);
	}
	.name > h2 {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		margin: 0;
		font-size: 1.1rem;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.head > :global(*) {
		flex: 1;
		min-width: 0;
	}
	/* --pane-gutter: the pane's side inset, given by where it sits, inside each scroll box. */
	.subject-pane :global([data-scope='tabs'][data-part='root'] > :has(> [data-part='list'])) {
		margin-inline: calc(var(--pane-gutter, 0rem) - var(--band-reach));
	}
	.subject-pane > :global(.rail-tabs[data-along='left'] > * > [data-part='list']) {
		margin-inline-start: calc(var(--pane-gutter, 0rem) - var(--band-reach));
	}
	.subject-pane > :global(.rail-tabs[data-along='top'] > * > [data-part='list']) {
		margin-inline: calc(var(--pane-gutter, 0rem) - var(--band-reach));
		margin-bottom: var(--space-1);
	}
	/* On a window too short for every view under the head, the rail starts at the pane's top with
	   the head beside it, so a small laptop still shows them all (plan M159). */
	@media (max-height: 47rem) {
		[data-beside='side'] > .head {
			margin-inline-start: calc(
				var(--pane-gutter, 0rem) - var(--band-reach) + 4.25 * var(--u) + var(--space-2)
			);
		}
		[data-beside='side'] > .head + :global(.rail-tabs > * > [data-part='list']) {
			margin-top: calc(
				-1 * (var(--tap-target) + var(--space-2))
			); /* overlap-ok: the head leaves the rail's column free */
		}
	}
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
	}
	.subject > :global([data-part='root'] > [data-part='content']:not([hidden])) {
		padding-top: var(--space-2);
	}
	.subject {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
</style>
