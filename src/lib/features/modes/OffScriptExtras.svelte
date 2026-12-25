<script lang="ts">
	import { scriptCharacters as scriptCharactersOf } from './script-characters.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { untrack } from 'svelte';
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import {
		announceBounds,
		announcedRange,
		extraCandidates,
		extraCounts,
		extraTotal,
		NO_RESTRICTIONS,
		rollExtras,
		STANDARD
	} from '#lib/core/modes/index.ts';
	import { gameCharacters } from '#lib/core/data/game-characters.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { gameDealtTypes } from '#lib/core/rules/setup/distribution.ts';
	import { setupComplete } from '#lib/core/rules/setup/bag-plan.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import CharacterPicker from '#lib/features/characters/CharacterPicker.svelte';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { typeLabel } from '#lib/features/reference/game-words.svelte.ts';
	import type { SetupGamePort } from '#lib/features/setup/game-port.ts';
	import { setupSelection } from '#lib/features/setup/selection.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { readGameMode } from './game-mode-store.ts';
	import { gameModeOf } from './game-mode.ts';
	import { readExtras, writeExtras } from './mode-extras.ts';

	/**
	 * The hidden extra characters of a rule like +1 or A Script of Infinite Possibilities, for
	 * the Storyteller's eyes only: characters from off the script, rolled at random, with the
	 * range the Storyteller may tell the table
	 * (https://chillclocktower.com/2024/04/28/a-script-of-infinite-possibilities/). They are
	 * kept off the game's script, which the players' phones show, and go into the setup
	 * selection as they change, so the bag and the draw treat them like any chosen character.
	 * Character selection shows them (Trevor, 2026-10-29: no step of their own), as does the
	 * board's corner menu.
	 */
	interface Props {
		port: SetupGamePort;
		/** How many are picked, as they change. */
		onchange?: (count: number) => void;
	}

	let { port, onchange }: Props = $props();

	const game = $derived(port.game!);
	const gameId = $derived(game.gameId);
	/** Once the game is set up the picks are only a record: the bag is already drawn. */
	const started = $derived(setupComplete(game));
	const record = $derived(readGameMode(gameId));
	const mode = $derived(gameModeOf(game) ?? STANDARD);
	const restrictions = $derived(record?.restrictions ?? NO_RESTRICTIONS);
	const pool = $derived(mode.setup.pool);
	const announce = $derived(pool?.kind === 'script-plus-hidden' && pool.announceRange);
	const scriptCharacters = $derived(scriptCharactersOf(game.script, port.lookup));

	/**
	 * One row per type the game deals, which the Storyteller may add a hidden character of
	 * (Trevor, 2026-10-19: one each of Townsfolk, Outsider, Minion and Demon), more where the
	 * mode adds several of a type. Any row can be left empty.
	 */
	const ruleset = $derived(rulesetOf(game.script));
	const dealtTypes = $derived(gameDealtTypes(ruleset));
	const rowTypes = $derived(
		dealtTypes.flatMap((type) =>
			Array.from({ length: Math.max(1, extraCounts(mode)[type] ?? 0) }, () => type)
		)
	);

	/** Every character of the game, on the script or off it. */
	let official = $state.raw<readonly Character[]>([]);
	/** The character in each row, or undefined for none. */
	let rows = $state.raw<(Character | undefined)[]>([]);

	/** Puts characters into the rows of their type, in order. */
	function fill(characters: readonly Character[]): (Character | undefined)[] {
		const left = [...characters];
		return rowTypes.map((type) => {
			const at = left.findIndex((c) => c.type === type);
			return at >= 0 ? left.splice(at, 1)[0] : undefined;
		});
	}

	$effect(() => {
		let cancelled = false;
		loadOfficialData()
			.then((data) => {
				if (cancelled) return;
				official = gameCharacters(ruleset.id, data);
				const saved = readExtras(gameId)?.flatMap((id) => official.find((c) => c.id === id) ?? []);
				if (saved) {
					rows = fill(saved);
					onchange?.(saved.length);
				} else untrack(roll);
			})
			.catch((e) => reportError(e, { area: 'grimoire' }));
		return () => (cancelled = true);
	});

	const extras = $derived(rows.filter((c): c is Character => c !== undefined));

	function keep(next: (Character | undefined)[]) {
		rows = next;
		const ids = next.flatMap((c) => (c ? [c.id] : []));
		writeExtras(gameId, ids);
		onchange?.(ids.length);
		if (!started) toSelection(new Set(ids));
	}

	/**
	 * Puts the extras into the setup selection as they change, taking out any earlier pick
	 * first: Character selection only offers the script, so an off-script character of a
	 * seated type selected there came from here.
	 */
	function toSelection(ids: ReadonlySet<CharacterId>) {
		setupSelection.open(gameId, game.seating.length);
		const onScript = new Set(scriptCharacters.map((c) => c.id));
		const types = new Set<string>(dealtTypes);
		for (const id of Object.keys(setupSelection.state.selection)) {
			const type = port.lookup?.get(id)?.type;
			if (!onScript.has(id) && !ids.has(id) && type && types.has(type))
				setupSelection.setCopies(id, 0);
		}
		for (const id of ids) if (setupSelection.copies(id) === 0) setupSelection.setCopies(id, 1);
	}

	function roll() {
		keep(fill(rollExtras(mode, scriptCharacters, official, restrictions, Math.random)));
	}

	function candidates(i: number): Character[] {
		return extraCandidates(
			mode,
			rowTypes[i],
			scriptCharacters,
			official,
			restrictions,
			rows.filter((c, j): c is Character => j !== i && c !== undefined)
		);
	}

	function rollOne(i: number) {
		const pool = candidates(i).filter((c) => c.id !== rows[i]?.id);
		if (pool.length === 0) return;
		const picked = pool[Math.floor(Math.random() * pool.length)];
		keep(rows.map((c, j) => (j === i ? picked : c)));
	}

	function set(i: number, character: Character | undefined) {
		keep(rows.map((c, j) => (j === i ? character : c)));
	}

	// Choosing a row's character from a list of the ones it can be.
	let choosing = $state(0);
	let picking = $state(false);
	const choices = $derived(picking ? candidates(choosing) : []);

	/** How many in all the mode allows (Trevor, 2026-10-18: 1 to 4 for Infinite Possibilities). */
	const total = $derived(extraTotal(mode));
	/**
	 * What to tell the table: any range that holds the real number (Trevor, 2026-10-19). Starts
	 * one either side; the Storyteller's own pick is kept while it still holds the number.
	 */
	const bounds = $derived(announceBounds(extras.length, total));
	let picked = $state<{ low?: number; high?: number }>({});
	const range = $derived.by((): [number, number] => {
		const [low, high] = announcedRange(extras.length, total);
		return [
			picked.low !== undefined && bounds.lows.includes(picked.low) ? picked.low : low,
			picked.high !== undefined && bounds.highs.includes(picked.high) ? picked.high : high
		];
	});

	/** How many may be picked, shown while the picks are outside it. */
	const outside = $derived(extras.length < total.min || extras.length > total.max);
</script>

<div class="off-script" data-testid="off-script">
	<div class="head">
		<!-- Roll again redraws every row; each row has its own tools. -->
		<Button icon="random" disabled={official.length === 0} onclick={roll}>
			{t('modes.extras.rollAll')}
		</Button>
		<!-- Its line is kept, so the box doesn't move when it shows. -->
		<p class="warn" class:shown={outside} role="status" data-testid="extras-needed">
			{total.min === total.max
				? t('modes.extras.needed', { range: String(total.min) })
				: t('modes.extras.needed', { range: `${total.min}–${total.max}` })}
		</p>
	</div>
	<!-- One row per type, always drawn, so choosing or rolling never moves anything. -->
	<ul class="extras" data-testid="extras">
		{#each rowTypes as type, i (i)}
			{@const extra = rows[i]}
			<li class="extra">
				<span class="muted">{typeLabel(type)}</span>
				<span class="pick">
					{#if extra}
						<CharacterPiece template="badge" characterId={extra.id} character={extra} />
					{:else}
						<NoneState inline />
					{/if}
				</span>
				<span class="tools">
					<IconButton
						icon="search"
						label={t('modes.extras.choose', { type: typeLabel(type) })}
						disabled={official.length === 0}
						onclick={() => {
							choosing = i;
							picking = true;
						}}
					/>
					<IconButton
						icon="random"
						label={extra
							? t('modes.extras.rollOne', { name: extra.name })
							: t('modes.extras.rollType', { type: typeLabel(type) })}
						disabled={official.length === 0}
						onclick={() => rollOne(i)}
					/>
					<DeleteButton
						label={t('modes.extras.clear', { type: typeLabel(type) })}
						disabled={!extra}
						onclick={() => set(i, undefined)}
					/>
				</span>
			</li>
		{/each}
	</ul>

	{#if announce}
		<div class="announce" data-testid="extras-range">
			<span>{t('modes.extras.announceLead')}</span>
			<Select
				label={t('modes.extras.announceLow')}
				hideLabel
				value={String(range[0])}
				options={bounds.lows.map((n) => ({ value: String(n), label: String(n) }))}
				onChange={(value) => (picked = { ...picked, low: Number(value) })}
			/>
			<span>{t('modes.extras.announceTo')}</span>
			<Select
				label={t('modes.extras.announceHigh')}
				hideLabel
				value={String(range[1])}
				options={bounds.highs.map((n) => ({ value: String(n), label: String(n) }))}
				onChange={(value) => (picked = { ...picked, high: Number(value) })}
			/>
			<span>{t('modes.extras.announceTail')}</span>
		</div>
	{/if}
</div>

<Dialog
	bind:open={picking}
	title={t('modes.extras.choose', { type: typeLabel(rowTypes[choosing] ?? dealtTypes[0]) })}
	size="full"
>
	<CharacterPicker
		characters={choices}
		onSelect={(id) => {
			const picked = choices.find((c) => c.id === id);
			if (picked) set(choosing, picked);
			picking = false;
		}}
	/>
</Dialog>

<style>
	.off-script {
		display: grid;
		gap: var(--space-2);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	.warn {
		margin: 0;
		color: var(--evil-text);
		visibility: hidden;
	}
	.warn.shown {
		visibility: visible;
	}
	.extras {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* Rows with dividers, not boxes (Trevor: stacked items are delineated). The pick's column
	   can shrink, so a long name ends in "…" inside its badge and the tools keep their place
	   (Trevor, 2026-10-23: "long name pushes rest of stuff to side"). */
	.extra {
		display: grid;
		grid-template-columns: minmax(calc(6 * var(--u)), auto) minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		padding-block: var(--space-1);
	}
	.extra + .extra {
		border-top: 1px solid var(--border); /* px-ok: hairline divider */
	}
	.pick {
		display: flex;
		min-width: 0;
	}
	.tools {
		display: flex;
		gap: var(--space-1);
	}
	.muted {
		color: var(--on-surface-muted);
	}
	.announce {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
</style>
