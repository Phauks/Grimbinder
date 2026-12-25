<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CardFace from '#lib/features/word-games/CardFace.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import SlotTrack from '../table/SlotTrack.svelte';
	import SpacePanel from '../table/SpacePanel.svelte';
	import type { RoundScreen } from './round-screens.ts';

	/**
	 * A round as the screens its players see, each drawn small and tapped to change what is on it
	 * (Trevor picked "The round, screen by screen", 2026-12-23), with the picked one's settings
	 * under them.
	 */
	interface Props {
		designer: Designer;
		screens: readonly RoundScreen[];
		/** What the card on the first screen says. */
		card?: Snippet;
		/** The settings of the screen picked, by its id. */
		settings: Snippet<[string]>;
	}
	let { designer, screens, card, settings }: Props = $props();

	const at = $derived(
		Math.max(
			0,
			screens.findIndex(({ id }) => id === designer.screen)
		)
	);
	const now = $derived(screens[at]);
</script>

<BuilderRow label={t('round-designer.sees')} wide>
	<div class="round">
		<SlotTrack
			title={t('round-designer.screens')}
			count={screens.length}
			picked={at}
			onPick={(i) => (designer.screen = screens[i]?.id)}
			shape="screens"
			testid="round-screens"
		>
			{#snippet slot(i)}
				{@const screen = screens[i]}
				{#if screen}
					<b class="title"><Icon name={screen.icon} /> {screen.title}</b>
					<!-- A drawing: its title and the line under it say what the screen is. -->
					<span class="phone" aria-hidden="true">
						{#if screen.clock}<span class="clock">{screen.clock}</span>{/if}
						{#if screen.card && card}<CardFace>{@render card()}</CardFace>{/if}
						{#if screen.heading}<b class="asks">{screen.heading}</b>{/if}
						{#if screen.keys?.length}
							<span class="keys" class:many={screen.keys.length > 3}>
								{#each screen.keys as key (key)}<span class="key">{key}</span>{/each}
							</span>
						{/if}
					</span>
					<small>{screen.small}</small>
				{/if}
			{/snippet}
		</SlotTrack>
		{#if now}
			<SpacePanel title={now.title}>
				<div class="fields">{@render settings(now.id)}</div>
			</SpacePanel>
		{/if}
	</div>
</BuilderRow>

<style>
	.round {
		--card-face: min(7rem, 100%);
		--card-face-text: 0.66rem;
		display: grid;
		gap: var(--space-3);
	}
	.title {
		display: flex;
		align-items: center;
		gap: 0.3rem;
	}
	.phone {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		width: min(8.4rem, 100%);
		height: 9.2rem;
		padding: 0.5rem 0.45rem;
		border: 0.14rem solid var(--on-surface-muted);
		border-radius: 0.9rem;
		background: var(--surface-raised);
		font-size: 0.78rem;
		overflow: hidden;
	}
	.clock {
		color: var(--accent);
		font-size: 1.35rem;
		font-variant-numeric: tabular-nums;
	}
	.keys {
		display: grid;
		gap: 0.3rem;
		width: 100%;
	}
	.keys.many {
		grid-template-columns: 1fr 1fr;
		font-size: 0.66rem;
	}
	.key {
		padding: 0.28rem 0.1rem;
		border: 0.06rem solid var(--on-surface-muted);
		border-radius: 0.5rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
		align-items: end;
		gap: var(--space-3);
	}
</style>
