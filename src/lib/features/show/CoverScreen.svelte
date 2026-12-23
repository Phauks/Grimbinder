<script lang="ts" module>
	/** What the grim cover may show: nothing from the grimoire, only what everyone knows. */
	export interface CoverDetails {
		/** The script's logo (scriptLogo), when it has one. */
		logo?: string;
		name?: string;
		/**
		 * The script asks not to write its title (`_meta.hideTitle`, for a logo that carries
		 * it): the name then shows only in the logo's place, when there is no logo.
		 */
		hideTitle?: boolean;
		author?: string;
		/** Who runs the game (Trevor, 2026-10-27: "Include storyteller name on grim cover"). */
		storyteller?: string;
		/** The night or day in play, such as "Day 2". */
		phase?: string;
		/** It is night: the app's logo has full moons. */
		night?: boolean;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import AppName from '#lib/features/shell/AppName.svelte';
	import ScriptLogo from '#lib/features/scripts/ScriptLogo.svelte';
	import ScriptNameMark from '#lib/features/scripts/ScriptNameMark.svelte';

	/**
	 * What the grim cover shows (Trevor, 2026-10-26: "It should show the timer, along with
	 * other non secret information such as the script logo"): the script's logo, name and
	 * author, the Storyteller, the night or day, and the day timer. Never anything from the grimoire.
	 */
	interface Props extends CoverDetails {
		/** The day timer, as the screen that opened the cover shows it. */
		timer?: Snippet;
		/**
		 * The Storyteller's controls that show nothing secret (Trevor, 2026-10-27: "seeing player
		 * view"), under the timer, whose front is Back to town (2026-11-03).
		 */
		actions?: Snippet;
	}

	let {
		logo,
		name,
		hideTitle = false,
		author,
		storyteller,
		phase,
		night = false,
		timer,
		actions
	}: Props = $props();

	let logoFailed = $state(false);
	$effect(() => {
		void logo;
		logoFailed = false;
	});
</script>

<div class="cover" data-testid="cover-details">
	<!-- The app's logo, between the lock and ✕ (Trevor, 2026-12-23: "Top left and grim cover"). -->
	<div class="app-logo" data-testid="cover-app-logo"><AppName {night} /></div>
	<!-- Without a logo, or if its link fails, the name takes the logo's place, styled like one
	     (Trevor, 2026-10-28), and is not written out again under it. A script that hides its
	     title still shows it here when it has no logo (Trevor, 2026-11-12: "When no script
	     logo, grim cover doesn't show name of script"). -->
	{#if logo && !logoFailed}<ScriptLogo
			src={logo}
			{name}
			class="cover-logo"
			onfail={() => (logoFailed = true)}
		/>{#if name && !hideTitle}<h2 class="name">{name}</h2>{/if}
	{:else if name}<h2 class="cover-logo name" data-testid="cover-name">
			<ScriptNameMark {name} />
		</h2>{/if}
	{#if author}<p class="author">{t('show.byAuthor', { author })}</p>{/if}
	{#if storyteller}<p class="author" data-testid="cover-storyteller">
			{t('settings.storytellerLine', { name: storyteller })}
		</p>{/if}
	{#if phase}<p class="phase" data-testid="cover-phase">{phase}</p>{/if}
	{#if timer}<div class="timer">{@render timer()}</div>{/if}
	{#if actions}<div class="actions" data-testid="cover-actions">{@render actions()}</div>{/if}
</div>

<style>
	.cover {
		--logo-height: calc(3 * var(--u));
		--logo-top: var(--space-2);
		--logo-band: calc(var(--tap-target) + var(--space-4));
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		height: 100%;
		padding: calc(var(--logo-band) + env(safe-area-inset-top)) var(--space-4)
			calc(var(--space-4) + env(safe-area-inset-bottom));
		text-align: center;
	}
	/* Its own band at the top, so it never meets the script's logo, taller where there is height. */
	.app-logo {
		position: absolute;
		top: calc(var(--logo-top) + env(safe-area-inset-top));
	}
	@media (min-height: 44rem) {
		.cover {
			--logo-height: calc(4 * var(--u));
			--logo-top: var(--space-4);
			--logo-band: calc(4 * var(--u) + var(--space-6) + var(--space-4));
		}
	}
	.cover :global(.cover-logo) {
		display: block;
		width: min(80%, calc(24 * var(--u)));
		height: 35dvh;
		flex: none;
	}
	.cover :global(.cover-logo img) {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	/* Readable over the game's background: a halo in the cover's own surface colour. */
	.cover {
		text-shadow:
			0 0 0.25em var(--surface),
			0 0 0.5em var(--surface),
			0 0 1em var(--surface);
	}
	.name {
		margin: 0;
		font-family: var(--font-heading);
		font-size: 1.8rem;
		color: var(--on-surface);
	}
	.author,
	.phase {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.phase {
		font-size: 1.2rem;
		font-weight: 600;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2);
		margin-top: var(--space-4);
	}
	/* Big enough to read across the table. */
	.timer {
		margin-top: var(--space-4);
		font-size: 2rem;
	}
</style>
