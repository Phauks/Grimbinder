<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';

	/**
	 * The pictures of Pro members who show theirs, without names, in one row that drifts past
	 * (Trevor, 2026-12-28: "a gallery scroll through their account images"). It holds still while
	 * pressed or pointed at. With animations off, or too few to fill the row, it doesn't move and
	 * is scrolled by hand.
	 */
	let { pictures }: { pictures: readonly string[] } = $props();
	/** One that no longer loads, such as a picture just taken off, leaves the row. */
	let gone = $state.raw<ReadonlySet<string>>(new Set());
	const shown = $derived(pictures.filter((each) => !gone.has(each)));
	let held = $state(false);
	let stripWidth = $state(0);
	let runWidth = $state(0);
	const drifts = $derived(stripWidth > 0 && runWidth > stripWidth);

	/** Keeps `runWidth` to the first copy's width. */
	function measure(node: HTMLElement, again: boolean): { destroy?(): void } {
		if (again) return {};
		const watch = new ResizeObserver(() => (runWidth = node.offsetWidth));
		watch.observe(node);
		return { destroy: () => watch.disconnect() };
	}
</script>

{#snippet run(again: boolean)}
	<ul class:again aria-hidden={again || undefined} use:measure={again}>
		{#each shown as picture (picture)}
			<li>
				<AvatarFace
					avatar="initials"
					name=""
					{picture}
					onfail={() => (gone = new Set([...gone, picture]))}
				/>
			</li>
		{/each}
	</ul>
{/snippet}

{#if pictures.length}
	<section aria-labelledby="pro-title">
		<h2 id="pro-title">{t('support.proMembers')}</h2>
		<div
			class="strip"
			class:drifts
			class:held
			style:--count={shown.length}
			data-testid="pro-gallery"
			role="presentation"
			bind:clientWidth={stripWidth}
			onpointerdown={() => (held = true)}
			onpointerup={() => (held = false)}
			onpointercancel={() => (held = false)}
			onpointerleave={() => (held = false)}
		>
			<div class="track">
				{@render run(false)}
				{#if drifts}{@render run(true)}{/if}
			</div>
		</div>
	</section>
{/if}

<style>
	section {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-family: var(--font-heading);
		font-size: 1.1rem;
		color: var(--heading);
	}
	.strip {
		overflow-x: auto;
		/* Room for the whole row, so it stays when its pictures can't be read. */
		min-height: 3.5rem;
	}
	.track {
		display: flex;
		width: max-content;
	}
	ul {
		display: flex;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		width: 3.5rem;
		height: 3.5rem;
		margin-inline-end: var(--space-2);
	}
	.drifts {
		overflow: hidden;
		mask-image: linear-gradient(
			to right,
			transparent,
			currentColor 8%,
			currentColor 92%,
			transparent
		);
	}
	/* The second copy follows the first, so half the track is a full round. */
	.drifts .track {
		animation: drift calc(var(--count) * 3s) linear infinite;
	}
	.drifts:hover .track,
	.drifts.held .track {
		animation-play-state: paused;
	}
	@keyframes drift {
		to {
			transform: translateX(-50%);
		}
	}
	:global(:root[data-motion-off]) .drifts {
		overflow-x: auto;
	}
	:global(:root[data-motion-off]) .drifts .track {
		animation: none;
	}
	:global(:root[data-motion-off]) .again {
		display: none;
	}
</style>
