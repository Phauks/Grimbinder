<script lang="ts">
	interface Props {
		/** The heading's words, such as "Night" or "Bag draw". */
		title: string;
		/** The section's first heading, right under its name: no space above. */
		first?: boolean;
		/** Over several headings, as what only some games use is in Sound. */
		part?: boolean;
	}

	let { title, first = false, part = false }: Props = $props();
</script>

<!-- A plain heading over a run of settings in one section, so a long list scans (Trevor,
     2026-10-17). One look in every section (Trevor, 2026-10-24); it starts a new run, so the
     first setting under it has no line above. -->
<h3 class="setting-heading" data-first={first || undefined} data-part={part || undefined}>
	{title}
</h3>

<style>
	.setting-heading {
		margin: var(--space-5) 0 var(--space-1);
		font-family: var(--font-control);
		font-size: 0.75rem;
		color: var(--on-surface-muted);
	}
	.setting-heading[data-first] {
		margin-top: 0;
	}
	/* The heading under it starts the part, so it stands close. */
	.setting-heading[data-part] {
		margin-top: var(--space-6);
		font-size: 1.15rem;
		color: var(--on-surface);
	}
	.setting-heading[data-part] + :global(.setting-heading) {
		margin-top: var(--space-2);
	}
</style>
