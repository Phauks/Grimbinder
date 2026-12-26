<script lang="ts">
	import {
		MOVING_BACKGROUNDS,
		MOVING_IDS,
		movingDefaults,
		type MovingId
	} from '#lib/core/backgrounds/moving.ts';
	import type { BackgroundScene, GameBackground } from '#lib/core/backgrounds/background-file.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import {
		STILL_BACKGROUNDS,
		STILL_IDS,
		stillDefaults,
		type StillId
	} from '#lib/core/backgrounds/still.ts';
	import { openSearch } from '#lib/features/workshop/search-kind.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { choiceOf, type BackgroundChoice } from './backgrounds.ts';
	import LayerThumbs from './moving/LayerThumbs.svelte';
	import SceneThumb from './SceneThumb.svelte';
	import { libraryBackgrounds, sameScene } from './library-backgrounds.svelte.ts';

	/**
	 * The background tiles, in the open board's Background row and the default's in Settings:
	 * None first (Trevor, 2026-10-18) with the one the game brings (M201), then two labelled groups, Still (M72) and Animated
	 * (M43) (Trevor, 2026-11-06: option A). A tile keeps its own settings when it is already
	 * the one chosen.
	 */
	interface Props {
		/** The choice in use; undefined reads as the game's own. */
		current: BackgroundChoice | undefined;
		/** The background the open board's game brings. */
		gameOwn?: GameBackground;
		labelledBy: string;
		onChoose: (choice: BackgroundChoice) => void;
	}
	let { current, gameOwn, labelledBy, onChoose }: Props = $props();

	/** The Library background the choice is, settings and all (Trevor, 2026-12-18). */
	const fromLibrary = $derived(
		current && libraryBackgrounds.list.find((b) => sameScene(b.scene, current))
	);
	$effect(() => void libraryBackgrounds.load());
	const layered = $derived([
		...(gameOwn ? [gameOwn.layers] : []),
		...libraryBackgrounds.list.flatMap(({ scene }) =>
			scene.kind === 'layers' ? [scene.layers] : []
		)
	]);
	const stillId = $derived(current?.kind === 'preset' && !fromLibrary ? current.id : undefined);

	/** Search, open on the Workshop's backgrounds. */
	function findInWorkshop() {
		openSearch('background');
	}

	function chooseStill(id: StillId) {
		if (stillId === id) return;
		onChoose({ kind: 'preset', id, params: stillDefaults(id) });
	}
	function chooseMoving(id: MovingId) {
		if (current?.kind === 'moving' && current.id === id && !fromLibrary) return;
		onChoose({ kind: 'moving', id, params: movingDefaults(id) });
	}
</script>

{#snippet picture(scene: BackgroundScene)}
	<span class="frame"><SceneThumb {scene} /></span>
{/snippet}

<div class="groups" role="group" aria-labelledby={labelledBy}>
	<div class="presets">
		<button
			type="button"
			class="preset"
			aria-pressed={current?.kind === 'none'}
			onclick={() => onChoose({ kind: 'none' })}
		>
			<span class="frame none"></span>
			<span>{t('settings.backgroundNone')}</span>
		</button>
		<button
			type="button"
			class="preset"
			data-testid="background-game-own"
			aria-pressed={!current || current.kind === 'game'}
			onclick={() => onChoose({ kind: 'game' })}
		>
			{#if gameOwn}{@render picture({ kind: 'layers', layers: gameOwn.layers })}{:else}<span
					class="frame none"
				></span>{/if}
			<span>{t('settings.backgroundGameOwn')}</span>
		</button>
	</div>
	<div class="group" role="group" aria-labelledby="{labelledBy}-still">
		<span class="heading" id="{labelledBy}-still">Still</span>
		<div class="presets">
			{#each STILL_IDS as id (id)}
				<button
					type="button"
					class="preset"
					data-still={id}
					aria-pressed={stillId === id}
					onclick={() => chooseStill(id)}
				>
					{@render picture({ kind: 'preset', id, params: stillDefaults(id) })}
					<span>{STILL_BACKGROUNDS[id].label}</span>
				</button>
			{/each}
		</div>
	</div>
	<div class="group" role="group" aria-labelledby="{labelledBy}-animated">
		<span class="heading" id="{labelledBy}-animated">Animated</span>
		<div class="presets">
			{#each MOVING_IDS as id (id)}
				<button
					type="button"
					class="preset"
					data-moving={id}
					aria-pressed={current?.kind === 'moving' && current.id === id && !fromLibrary}
					onclick={() => chooseMoving(id)}
				>
					{@render picture({ kind: 'moving', id, params: movingDefaults(id) })}
					<span>{MOVING_BACKGROUNDS[id].label}</span>
				</button>
			{/each}
		</div>
	</div>
	<div class="group" role="group" aria-labelledby="{labelledBy}-library">
		<span class="heading" id="{labelledBy}-library">{t('settings.backgroundLibrary')}</span>
		<div class="presets">
			{#each libraryBackgrounds.list as background (background.id)}
				<button
					type="button"
					class="preset"
					data-library={background.id}
					aria-pressed={fromLibrary?.id === background.id}
					onclick={() => onChoose(choiceOf(background))}
				>
					{@render picture(background.scene)}
					<span>{background.name}</span>
				</button>
			{:else}
				<NoneState icon="photo" text={t('none.backgrounds')} />
			{/each}
		</div>
		<Button icon="search" onclick={findInWorkshop}>{t('settings.backgroundFind')}</Button>
		<LayerThumbs all={layered} />
	</div>
</div>

<style>
	.groups,
	.group {
		position: relative;
		display: grid;
		gap: var(--space-2);
	}
	.groups {
		gap: var(--space-3);
	}
	.heading {
		color: var(--on-surface-muted);
		font: 600 0.8rem var(--font-control);
	}
	.presets {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(6 * var(--u)), 1fr));
		gap: var(--space-2);
	}
	.preset {
		display: grid;
		justify-items: center;
		gap: var(--space-1);
		min-height: var(--tap-target);
		padding: var(--space-1);
		border: 0.1rem solid transparent;
		border-radius: var(--radius-md);
		background: none;
		color: inherit;
		font: 600 0.8rem var(--font-control);
		cursor: pointer;
	}
	.preset[aria-pressed='true'] {
		border-color: var(--accent);
	}
	.frame {
		display: block;
		width: 100%;
		aspect-ratio: 3 / 2;
		border-radius: var(--radius-md);
		box-shadow: inset 0 0 0 0.06rem var(--border);
	}
	.frame.none {
		background: var(--surface);
	}
</style>
