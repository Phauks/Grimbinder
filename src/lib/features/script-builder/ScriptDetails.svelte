<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { DESCRIPTION_MAX_LENGTH as DESCRIPTION_MAX } from '#lib/core/data/types.ts';
	import { builderRuleset, DEFAULT_GAME } from '#lib/core/data/game-characters.ts';
	import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
	import { scriptModes, STANDARD } from '#lib/core/modes/registry.ts';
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
	 * Game drop-down first, as in the Mode builder, 2026-12-18), then its name, author, version,
	 * description, game mode and usual counts. The game mode and usual counts follow the game
	 * (Trevor, 2026-12-18: Teensyville is a Clocktower mode), and a game without them has no row
	 * for them.
	 */
	interface Props {
		/** What the script is measured against, by type id; empty when the game has no usual counts. */
		expected: Readonly<Record<string, number>>;
		/** After the game changes. */
		onGame: (game: string) => void;
	}

	let { expected, onGame }: Props = $props();

	const d = $derived(draft.current);
	const game = $derived(d.game ?? DEFAULT_GAME);
	/** The game's modes that shape its scripts, after Standard; none, no Game mode row. */
	const modes = $derived(scriptModes(builderRuleset(game)));
	const modeOptions = $derived([
		{ value: STANDARD.id, label: STANDARD.name },
		...modes.map((m) => ({ value: m.id, label: m.name }))
	]);
	const types = $derived(Object.keys(expected));
	const gameOptions = ALL_RULESETS.map((r) => ({ value: r.id, label: r.name }));
	let expectedOpen = $state(false);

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
	<!-- First, as in the Mode builder (Trevor picked A, 2026-12-18). -->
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
	<!-- Always shown, so opening a script never moves the page. -->
	<p class="variation" data-testid="variation-of">
		<span>{t('script-builder.variationOf')}</span>
		{d.variationOf?.name || t('common.none')}
	</p>
</section>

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
