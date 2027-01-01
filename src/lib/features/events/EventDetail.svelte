<script lang="ts">
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { eventPicturePath } from '#lib/core/events/events.ts';
	import { paragraphs } from '#lib/core/news/news.ts';
	import ProfileLinks from '#lib/features/player/ProfileLinks.svelte';
	import PictureGallery from '#lib/features/workshop/PictureGallery.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import WebText from '#lib/ui/primitives/WebText.svelte';
	import { isWaiting, type ListedEvent } from './events.svelte.ts';
	import {
		checkedText,
		countryText,
		daysText,
		editedText,
		siteText,
		weekdaysText
	} from './event-text.ts';

	/**
	 * Everything about one event, in parts a line apart (Trevor, 2026-12-31: "better delineation
	 * of event details"): what decides whether to go, side by side; its own site; then a part each
	 * for its words, pictures, rules and links, named down the left.
	 */
	interface Props {
		event: ListedEvent;
		/** Its name isn't on the page's bar, so it goes here. */
		named: boolean;
		/** The reader is one, so they are told what to check. */
		admin: boolean;
		/** The reader suggested it. */
		mine: boolean;
		/** The buttons beside its name. */
		tools?: Snippet;
		/** What may be decided about one that waits. */
		decide?: Snippet;
	}
	let { event, named, admin, mine, tools, decide }: Props = $props();

	/** The picture check holds these back, so there is nothing to show. */
	const lost = new SvelteSet<string>();
	const shown = (hash: string) => {
		const path = eventPicturePath(event.id, hash);
		return lost.has(path) ? [] : [path];
	};
	const logo = $derived(event.logo && shown(event.logo)[0]);
	const pictures = $derived(event.pictures.flatMap(shown));
</script>

{#snippet part(title: string, body: Snippet)}
	<section>
		<svelte:element this={named ? 'h3' : 'h2'} class="part">{title}</svelte:element>
		<div class="body">{@render body()}</div>
	</section>
{/snippet}

{#snippet about()}
	<div class="words">
		{#each paragraphs(event.about) as paragraph, i (i)}<p><WebText text={paragraph} /></p>{/each}
	</div>
{/snippet}
{#snippet gallery()}
	<div class="gallery">
		{#key event.id}<PictureGallery {pictures} onLost={(src) => lost.add(src)} />{/key}
	</div>
{/snippet}
{#snippet conduct()}
	{#if event.conduct}<ProfileLinks links={[event.conduct]} look="pills" />{:else}<span class="none"
			>{t('events.notGiven')}</span
		>{/if}
{/snippet}
{#snippet links()}<ProfileLinks links={event.links} look="pills" />{/snippet}

<article data-testid="event">
	{#if named || logo}
		<header>
			{#if logo}<img src={logo} alt="" onerror={() => lost.add(logo)} />{/if}
			{#if named}<h2 class="sign-title">{event.name}</h2>{/if}
			{#if tools}<div class="tools">{@render tools()}</div>{/if}
		</header>
	{/if}
	{#if isWaiting(event)}
		<div class="check">
			<div>
				{#if event.edited}
					<p>{t('events.edited', { parts: editedText(event.edited) })}</p>
					<p>
						{mine
							? t('events.approveText')
							: event.by
								? t('events.unapprovedBy', { name: event.by })
								: t('events.unapprovedUnnamed')}
					</p>
				{:else if admin}
					<p>
						{event.by ? t('events.suggestedBy', { name: event.by }) : t('events.suggestedUnnamed')}
					</p>
					<p>{t('events.checkPlace')}</p>
				{:else}<p>{t('events.waiting')}</p>{/if}
			</div>
			{@render decide?.()}
		</div>
	{/if}
	<dl>
		<div>
			<dt>{t('events.when')}</dt>
			<dd><strong>{daysText(event)}</strong><span>{weekdaysText(event, 'long')}</span></dd>
		</div>
		<div>
			<dt>{t('events.where')}</dt>
			<dd>
				{#if event.place}
					<strong>{event.place.venue}</strong><span
						>{event.place.city}, {countryText(event.place.country)}</span
					>
				{:else}<strong>{t('events.online')}</strong>{/if}
			</dd>
		</div>
		<div>
			<dt>{t('events.tickets')}</dt>
			<dd>
				{#if event.tickets}<strong>{event.tickets}</strong>{:else}<span>{t('events.notGiven')}</span
					>{/if}
			</dd>
		</div>
		<div>
			<dt>{t('events.ages')}</dt>
			<dd>
				{#if event.ages}<strong>{t(`events.ages.${event.ages}`)}</strong>{:else}<span
						>{t('events.notGiven')}</span
					>{/if}
			</dd>
		</div>
	</dl>
	<div class="visit">
		<Button variant="accent" icon="website" href={event.site}
			>{t('events.visit', { site: siteText(event.site) })}</Button
		>
		<p>{t('events.notOurs')}</p>
	</div>
	{#if event.about}{@render part(t('events.about'), about)}{/if}
	{#if pictures.length}{@render part(t('events.pictures'), gallery)}{/if}
	{@render part(t('events.conduct'), conduct)}
	{#if event.links.length}{@render part(t('events.links'), links)}{/if}
	{#if !isWaiting(event)}<p class="checked">{checkedText(event.checked)}</p>{/if}
</article>

<style>
	article {
		--edge: var(--space-6);
		container-type: inline-size;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
	}
	header {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		padding: var(--space-5) var(--edge);
	}
	img {
		flex: none;
		width: 5rem;
		height: 5rem;
		border-radius: var(--radius-md);
		background: var(--artwork-ground);
		object-fit: contain;
	}
	.sign-title {
		flex: 1;
		min-width: 0;
		margin: 0;
		font-size: 1.9rem;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}
	.tools {
		display: flex;
		flex: none;
		align-self: start;
		margin-inline-start: auto;
	}
	p {
		margin: 0;
	}
	.check {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-3) var(--edge);
		border-top: var(--card-border);
		background: var(--surface-raised);
	}
	/* What decides whether to go, each in a column of its own. */
	dl {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr) minmax(0, 0.8fr) minmax(0, 1fr);
		margin: 0;
		border-block: var(--card-border);
	}
	dl > div {
		display: grid;
		align-content: start;
		gap: var(--space-2);
		padding: var(--space-4);
	}
	dl > div:first-child {
		padding-inline-start: var(--edge);
	}
	dl > div + div {
		border-inline-start: var(--card-border);
	}
	dt {
		color: var(--on-surface-muted);
		font-family: var(--font-control);
		font-size: 0.9rem;
		font-weight: var(--text-weight);
		line-height: calc(1.4 * var(--line-spacing));
	}
	dd {
		display: grid;
		gap: 0.2em;
		margin: 0;
		overflow-wrap: anywhere;
	}
	dd strong {
		font-size: 1.1rem;
		font-weight: 600;
		line-height: calc(1.35 * var(--line-spacing));
	}
	dd span,
	.none,
	.visit p,
	.checked {
		color: var(--on-surface-muted);
	}
	.visit {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3) var(--space-4);
		padding: var(--space-4) var(--edge) var(--space-5);
	}
	.visit p {
		flex: 1 1 16rem;
		max-width: 26rem;
		font-size: 0.95rem;
	}
	/* Its name down the left, so the parts read as a list of their own. */
	section {
		display: grid;
		grid-template-columns: 8rem minmax(0, 1fr);
		gap: var(--space-2) var(--space-4);
		padding: var(--space-4) var(--edge);
		border-top: var(--card-border);
	}
	section:has(.words) {
		padding-block: var(--space-5);
	}
	.part {
		margin: 0;
		font-size: 1rem;
		font-weight: 600;
	}
	section:has(:global(.pills)) .part {
		align-self: center;
	}
	.words {
		display: grid;
		gap: var(--space-3);
		max-width: 65ch;
	}
	.words p {
		line-height: calc(1.55 * var(--line-spacing));
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.gallery {
		max-width: 40rem;
	}
	.checked {
		padding: var(--space-4) var(--edge) var(--space-6);
		border-top: var(--card-border);
		font-size: 0.9rem;
	}
	@container (max-width: 44rem) {
		/* Its name under its logo and buttons, at full width. */
		header:has(img, .tools) {
			flex-wrap: wrap;
		}
		.sign-title {
			flex: 1 0 100%;
			order: 1;
			font-size: 1.7rem;
		}
		/* One a line, its label beside it. */
		dl {
			grid-template-columns: minmax(0, 1fr);
		}
		dl > div,
		dl > div:first-child {
			grid-template-columns: 5rem minmax(0, 1fr);
			gap: var(--space-3);
			padding: var(--space-3) var(--edge);
		}
		dl > div + div {
			border-inline-start: 0;
			border-top: var(--card-border);
		}
		dt {
			padding-top: 0.15rem;
		}
		section {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (max-width: 44rem) {
		article {
			--edge: var(--page-gutter);
		}
		header {
			padding-block: var(--space-4);
		}
		img {
			width: 4rem;
			height: 4rem;
		}
	}
</style>
