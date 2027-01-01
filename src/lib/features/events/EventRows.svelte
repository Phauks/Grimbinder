<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { ListedEvent } from './events.svelte.ts';
	import { countryText, dayNumber, sameMonth, shortDay, weekdaysText } from './event-text.ts';

	/** Some events under one heading, such as a month's, each opening beside the list. */
	interface Props {
		label: string;
		events: readonly ListedEvent[];
		current?: string;
		testid?: string;
	}
	let { label, events, current, testid }: Props = $props();
	const id = $props.id();
</script>

<section aria-labelledby={id} data-testid={testid}>
	<h2 {id}>{label}</h2>
	<ul>
		{#each events as event (event.id)}
			<li>
				<a
					href={resolve('/events/[id]', { id: event.id })}
					aria-current={event.id === current ? 'true' : undefined}
				>
					<span class="date">
						<span class="days"
							>{dayNumber(event.from)}{#if event.from !== event.to && sameMonth(event)}<span
									class="dash">-</span
								>{dayNumber(event.to)}{/if}</span
						>
						<span class="sub"
							>{sameMonth(event)
								? weekdaysText(event, 'short')
								: t('events.toDay', { to: shortDay(event.to) })}</span
						>
					</span>
					<span class="what">
						<span class="name">{event.name}</span>
						<span class="sub"
							>{event.place
								? `${event.place.city}, ${countryText(event.place.country)}`
								: t('events.online')}</span
						>
					</span>
				</a>
			</li>
		{/each}
	</ul>
</section>

<style>
	h2 {
		margin: 0;
		padding: var(--space-4) var(--space-4) var(--space-2);
		font-size: 1.05rem;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: var(--card-border);
	}
	li {
		border-bottom: var(--card-border);
	}
	a {
		display: grid;
		grid-template-columns: 5.5rem minmax(0, 1fr);
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		padding: var(--space-3) var(--space-4);
		color: inherit;
		text-decoration: none;
	}
	a:hover {
		background: var(--surface-hover);
	}
	a[aria-current] {
		background: var(--surface-selected);
	}
	.date,
	.what {
		display: grid;
		gap: 0.15em;
		min-width: 0;
	}
	.days {
		font-family: var(--font-heading);
		font-size: 1.35rem;
		font-weight: var(--font-heading-weight);
		font-variant-numeric: tabular-nums;
		line-height: 1.1;
		white-space: nowrap;
	}
	a[aria-current] .days {
		color: var(--heading);
	}
	.dash {
		margin-inline: 0.1em;
		opacity: 0.6;
	}
	.name {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.sub {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
