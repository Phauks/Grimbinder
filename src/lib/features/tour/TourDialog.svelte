<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { describeThrown } from '#lib/features/errors/app-error.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import type { FrameTarget } from '#lib/features/shell/app-frame.ts';
	import AppFrame from '#lib/features/shell/AppFrame.svelte';
	import type { DemoGames } from '#lib/features/showcase/demo-game-ids.ts';
	import { loadDemoGames } from '#lib/features/showcase/demo-games.ts';
	import FeatureRing from '#lib/features/showcase/FeatureRing.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';

	/**
	 * How a first game goes, in four steps of the real app with a gold ring round what each is about
	 * (plan M223; Trevor, 2026-12-31): the Room, Home's games, then the Features page's demo game at
	 * night and at the vote. Four at most: longer tours are mostly left unfinished. It ends on
	 * Create Room, the first thing to do.
	 */
	let { open = $bindable(false) }: { open?: boolean } = $props();

	const steps = [
		{ id: 'room', spot: '[data-testid="room-join"]', to: () => ({ page: '/room' }) },
		{ id: 'game', spot: '[data-testid="home-games"]', to: () => ({ page: '/' }) },
		{
			id: 'night',
			spot: '[data-testid="pane-night"]',
			to: (games) => ({ gameId: games.day, view: 'night' })
		},
		{
			id: 'vote',
			spot: '[data-testid="pane-votes"]',
			to: (games) => ({ gameId: games.day, view: 'votes' })
		}
	] as const satisfies { id: string; spot: string; to: (games: DemoGames) => FrameTarget }[];

	let at = $state(0);
	let games = $state.raw<DemoGames>();
	let error = $state<string>();
	let frame = $state<HTMLIFrameElement>();
	let next = $state<HTMLElement>();
	let width = $state(0);
	let height = $state(0);
	const step = $derived(steps[at]);
	const last = $derived(at === steps.length - 1);
	const target = $derived<FrameTarget | undefined>(games && step.to(games));

	/** The steps beside the app; under it on a phone or an upright tablet. */
	const beside = new MediaQuery('min-width: 60rem', false);
	/**
	 * CSS pixels: a computer's screen, wide enough for the app's own pane; the shortest screen the
	 * Room's whole table fits on; and the frame's border. The app is drawn smaller to fit.
	 */
	const WIDE = 1100;
	const SHORTEST = 500;
	const FRAME_EDGE = 6;
	const device = $derived.by(() => {
		const room = {
			width: Math.max(width - FRAME_EDGE, 1),
			height: Math.max(height - FRAME_EDGE, 1)
		};
		const by = beside.current ? WIDE / room.width : Math.max(SHORTEST / room.height, 1);
		return { width: Math.round(room.width * by), height: Math.round(room.height * by) };
	});

	// From the first step each time it opens, in a demo game as it was made.
	$effect(() => {
		if (open) untrack(() => void start());
	});
	async function start() {
		at = 0;
		games = undefined;
		error = undefined;
		try {
			games = await loadDemoGames(await loadOfficialData());
		} catch (e) {
			// Shown in place, so no corner card as well.
			error = describeThrown(e).message;
			reportError(e, { area: 'showcase', notify: false });
		}
	}

	function forward() {
		if (!last) {
			at++;
			return;
		}
		open = false;
		void goto(resolve('/room'));
	}
</script>

<Dialog
	bind:open
	size="max"
	title={t('tour.title')}
	initialFocus={() => next?.querySelector('button') ?? null}
>
	<div class="tour">
		<div class="screen" bind:clientWidth={width} bind:clientHeight={height}>
			{#if error}
				<p role="alert">{t('showcase.loadError', { error })}</p>
			{:else if target}
				<AppFrame
					{target}
					{device}
					room={width}
					roomHeight={height}
					title={t('showcase.screen')}
					testid="tour-frame"
					samples
					bind:frame
				/>
				<FeatureRing {frame} spot={step.spot} feature={step.id} />
			{/if}
		</div>
		<div class="side">
			<ol>
				{#each steps as { id }, i (id)}
					<li class:on={i === at}>
						<button
							type="button"
							aria-label={t('tour.numbered', { number: i + 1, name: t(`tour.step.${id}`) })}
							aria-current={i === at ? 'step' : undefined}
							onclick={() => (at = i)}
						>
							<span class="n">{i + 1}</span><span class="name">{t(`tour.step.${id}`)}</span>
						</button>
						<p>{t(`tour.line.${id}`)}</p>
					</li>
				{/each}
			</ol>
			<div class="acts">
				<Button variant="quiet" disabled={at === 0} onclick={() => at--}>{t('common.back')}</Button>
				<span class="next" bind:this={next}
					><Button variant="accent" onclick={forward}
						>{last ? t('shell.createRoom') : t('tour.next')}</Button
					></span
				>
			</div>
		</div>
	</div>
</Dialog>

<style>
	.tour {
		display: grid;
		grid-template-columns: minmax(0, 1fr) calc(19 * var(--u));
		gap: var(--space-5);
		height: 100%;
		min-height: 0;
	}
	.screen {
		position: relative;
		min-width: 0;
		min-height: 0;
		contain: size;
	}
	.side {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		gap: var(--space-4);
		min-height: 0;
	}
	ol {
		display: grid;
		align-content: center;
		gap: var(--space-5);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		position: relative;
	}
	/* The line that joins the steps. */
	li:not(:last-child)::before {
		content: '';
		position: absolute;
		top: 2.6rem;
		bottom: calc(-1 * var(--space-5) - 0.2rem);
		left: 1.2rem;
		width: 0.125rem;
		background: var(--border);
	}
	li button {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: var(--on-surface-muted);
		font: inherit;
		font-size: 1.15rem;
		text-align: start;
	}
	.n {
		display: grid;
		place-items: center;
		flex: none;
		width: 2.5rem;
		height: 2.5rem;
		border: 0.125rem solid var(--border);
		border-radius: 50%;
		background: var(--surface-raised);
		font-family: var(--font-heading);
	}
	li p {
		margin: 0;
		padding-inline-start: calc(2.5rem + var(--space-3));
		color: var(--on-surface-muted);
		line-height: calc(1.5 * var(--line-spacing));
	}
	.on button {
		color: var(--heading);
		font-weight: 700;
	}
	.on .n {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--on-accent);
	}
	.on p {
		color: inherit;
	}
	.acts {
		display: grid;
		grid-template-columns: 1fr 1.6fr;
		gap: var(--space-2);
		padding-bottom: var(--space-1);
	}
	.next {
		display: grid;
	}
	@media not all and (min-width: 60rem) {
		.tour {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: minmax(0, 1fr) auto;
			gap: var(--space-3);
		}
		ol {
			grid-template-columns: repeat(4, 2.5rem);
			justify-content: center;
			gap: var(--space-2) var(--space-5);
			min-height: 9rem;
			align-content: start;
			position: relative;
		}
		li {
			position: static;
		}
		li:not(:last-child)::before {
			display: none;
		}
		li .name,
		li p {
			display: none;
		}
		.on .name {
			display: block;
			position: absolute;
			inset: 3.2rem 0 auto;
			text-align: center;
			font-size: 1.25rem;
		}
		.on p {
			display: block;
			position: absolute;
			inset: 5.1rem 0 auto;
			padding: 0 var(--space-2);
			text-align: center;
		}
		.acts {
			padding-bottom: var(--space-3);
		}
	}
</style>
