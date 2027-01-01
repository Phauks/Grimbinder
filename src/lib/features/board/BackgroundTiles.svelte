<script lang="ts">
	import type { BackgroundScene, GameBackground } from '#lib/core/backgrounds/background-file.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { openSearch } from '#lib/features/workshop/search-kind.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { choiceOf, type BackgroundChoice } from './backgrounds.ts';
	import LayerThumbs from './moving/LayerThumbs.svelte';
	import SceneThumb from './SceneThumb.svelte';
	import { libraryBackgrounds, sameScene } from './library-backgrounds.svelte.ts';

	/**
	 * The background tiles, in the open board's Background row and the default's in Settings:
	 * None first (Trevor, 2026-10-18) with the one the game brings (M201), then the Library's. The
	 * app has none built in: its nine are on the Workshop (Trevor, 2026-12-25).
	 */
	interface Props {
		/** The choice in use; undefined reads as the game's own. */
		current: BackgroundChoice | undefined;
		/** The background the open board's game brings. */
		gameOwn?: GameBackground;
		/** Offers the game's own; not for a place, which is plain without one of its own. */
		offersGame?: boolean;
		labelledBy: string;
		onChoose: (choice: BackgroundChoice) => void;
	}
	let { current, gameOwn, offersGame = true, labelledBy, onChoose }: Props = $props();

	/** The Library background the choice is, layer for layer (Trevor, 2026-12-18). */
	const fromLibrary = $derived(
		current && libraryBackgrounds.list.find((b) => sameScene(b.scene, current))
	);
	$effect(() => void libraryBackgrounds.load());
	const layered = $derived([
		...(gameOwn ? [gameOwn.layers] : []),
		...libraryBackgrounds.list.map(({ scene }) => scene.layers)
	]);

	/** Search, open on the Workshop's backgrounds. */
	function findInWorkshop() {
		openSearch('background');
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
		{#if offersGame}<button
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
			</button>{/if}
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
				<div class="empty"><NoneState icon="photo" text={t('none.backgrounds')} /></div>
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
	.empty {
		grid-column: 1 / -1;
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
