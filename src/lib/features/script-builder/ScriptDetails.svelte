<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { DESCRIPTION_MAX_LENGTH as DESCRIPTION_MAX } from '#lib/core/data/types.ts';
	import { builderRuleset, DEFAULT_GAME } from '#lib/core/data/game-characters.ts';
	import { boardGameOptions } from '#lib/features/modes/board-games.ts';
	import { allModes } from '#lib/features/modes/custom-modes.svelte.ts';
	import { scriptModes, STANDARD } from '#lib/core/modes/registry.ts';
	import type { Character } from '#lib/core/data/types.ts';
	import MadeFontsDialog from '#lib/features/fonts/MadeFontsDialog.svelte';
	import { styleOf } from '#lib/features/fonts/font-styles.ts';
	import { FONTS } from '#lib/ui/fonts/catalogue.ts';
	import ScriptNameFields from '#lib/features/scripts/ScriptNameFields.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import RichTextField from '#lib/ui/primitives/RichTextField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { scriptBuilderDraft as draft } from './draft.svelte.ts';
	import ScriptRules from './ScriptRules.svelte';
	import ExpectedCountsDialog from './ExpectedCountsDialog.svelte';

	/**
	 * The Script builder's details: the game the script is built for, first (Trevor picked a
	 * Game drop-down first, as in the Game designer, 2026-12-18), then its name, author, version,
	 * description, game mode and usual counts. The game mode and usual counts follow the game
	 * (Trevor, 2026-12-18: Teensyville is a Clocktower mode), and a game without them has no row
	 * for them.
	 */
	interface Props {
		/** What the script is measured against, by type id; empty when the game has no usual counts. */
		expected: Readonly<Record<string, number>>;
		/** After the game changes. */
		onGame: (game: string) => void;
		/** The script's characters, for the fonts' preview. */
		characters: readonly Character[];
	}

	let { expected, onGame, characters }: Props = $props();

	const d = $derived(draft.current);
	const game = $derived(d.game ?? DEFAULT_GAME);
	/** The game's modes that shape its scripts, after Standard; none, no Game mode row. */
	const modes = $derived(scriptModes(builderRuleset(game), allModes()));
	const modeOptions = $derived([
		{ value: STANDARD.id, label: STANDARD.name },
		...modes.map((m) => ({ value: m.id, label: m.name }))
	]);
	const types = $derived(Object.keys(expected));
	const gameOptions = $derived(boardGameOptions());
	let expectedOpen = $state(false);
	let fontsOpen = $state(false);
	/** The fonts' style, or a mix's fonts by name. */
	const fontNames = $derived.by(() => {
		const fonts = d.fonts ?? {};
		const names = [...new Set(Object.values(fonts))].map((font) => FONTS[font].family);
		if (!names.length) return t('fonts.reader');
		const style = styleOf(fonts);
		return style ? t(style.label) : names.join(', ');
	});
	/** A game picked while characters are on the script, waiting to be confirmed. */
	let gameChange = $state<string>();
	let gameChangeOpen = $state(false);
	function choose(next: string) {
		if (next === game) return;
		if (d.ids.length === 0) return setGame(next);
		gameChange = next;
		gameChangeOpen = true;
	}
	function setGame(next: string) {
		draft.setGame(next);
		onGame(next);
	}
</script>

<section class="details" aria-label={t('script-builder.details')}>
	<!-- First, as in the Game designer (Trevor picked A, 2026-12-18). -->
	<Select
		label={t('script-builder.game')}
		value={game}
		options={gameOptions}
		testid="builder-game"
		onChange={choose}
	/>
	<ScriptNameFields
		name={d.name}
		author={d.author}
		version={d.scriptVersion ?? ''}
		onName={(v) => draft.setName(v)}
		onAuthor={(v) => draft.setAuthor(v)}
		onVersion={(v) => draft.setScriptVersion(v)}
	/>
	<!-- What the script is about, carried in its JSON (Trevor, 2026-12-13): the same rich
		     box as notes, with typed lists. -->
	<RichTextField
		label={t('script-builder.description')}
		value={d.description ?? ''}
		multiline
		lists
		rows={3}
		maxlength={DESCRIPTION_MAX}
		oninput={(v) => draft.setDescription(v)}
	/>
	<!-- What the script changes, on with it in New game (Trevor, 2026-12-22). -->
	<ScriptRules />
	<!-- The game mode the script is made for, which sets the counts it is measured by
	     (Teensyville; Trevor, 2026-12-18), for a game that has such modes. -->
	{#if modes.length > 0}
		<Select
			label={t('script-builder.mode')}
			value={d.mode ?? STANDARD.id}
			options={modeOptions}
			testid="builder-mode"
			onChange={(v) => draft.setMode(v === STANDARD.id ? undefined : v)}
		/>
	{/if}
	<!-- Each type's count to check against, when this script differs (Trevor, 2026-10-26). -->
	{#if types.length > 0}
		<div class="expected">
			<span id="builder-expected-label">{t('script-builder.expected')}</span>
			<Button
				variant="field"
				aria-labelledby="builder-expected-label builder-expected"
				id="builder-expected"
				data-testid="builder-expected"
				onclick={() => (expectedOpen = true)}
				>{types.map((type) => expected[type]).join(' / ')}</Button
			>
		</div>
	{/if}
	<!-- Trevor picked a style, then any part of it changed (2026-12-22). -->
	<div class="expected">
		<span id="builder-fonts-label">{t('fonts.title')}</span>
		<Button
			variant="field"
			aria-labelledby="builder-fonts-label builder-fonts"
			id="builder-fonts"
			data-testid="builder-fonts"
			onclick={() => (fontsOpen = true)}>{fontNames}</Button
		>
	</div>
	<!-- Always shown, so opening a script never moves the page. -->
	<p class="variation" data-testid="variation-of">
		<span>{t('script-builder.variationOf')}</span>
		{d.variationOf?.name || t('common.none')}
	</p>
</section>

<MadeFontsDialog
	bind:open={fontsOpen}
	fonts={d.fonts ?? {}}
	title={d.name.trim() || t('player.untitled')}
	{characters}
	onChange={(fonts) => draft.setFonts(fonts)}
/>
<ExpectedCountsDialog bind:open={expectedOpen} {expected} {types} custom={!!d.expected} />

<ConfirmDialog
	bind:open={gameChangeOpen}
	title={t('script-builder.gameChangeTitle', { game: builderRuleset(gameChange).name })}
	danger
	onConfirm={() => gameChange && setGame(gameChange)}
>
	<p>{t('script-builder.gameChangeBody')}</p>
</ConfirmDialog>

<style>
	.details {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	/* A row like a switch: its name, then the control at the end. */
	.expected {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: var(--tap-target);
		font-family: var(--font-control);
	}
	.variation {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		overflow-wrap: anywhere;
	}
	.variation span {
		color: var(--on-surface-muted);
	}
</style>
