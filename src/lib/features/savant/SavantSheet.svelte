<script lang="ts">
	import { dayLabel, nightLabel } from '#lib/features/reference/game-words.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AidMenu from '#lib/features/settings/AidMenu.svelte';
	import { untrack } from 'svelte';
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { CharacterType } from '#lib/core/data/index.ts';
	import { dawnGames, dayAhead } from '#lib/core/engine/index.ts';
	import {
		holdsAsGiven,
		partnerTruth,
		pickStatement,
		savantPair,
		savantSituation,
		savantStatements,
		typedStatement,
		type SavantAbout,
		type SavantMode,
		type SavantPart,
		type SavantStatement
	} from '#lib/core/rules/savant/savant.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import Sentence from '#lib/features/characters/Sentence.svelte';
	import { slot } from '#lib/features/characters/slots.ts';
	import { seatLabel, seatName } from '#lib/features/game/seat-label.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import ShowToPlayer from '#lib/features/show/ShowToPlayer.svelte';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import StorytellerVisit from '#lib/features/grimoire/StorytellerVisit.svelte';
	import type { Command } from '#lib/core/engine/index.ts';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { noteText, savedStatements, statementText } from './statement-text.ts';
	import { typeLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { ruleSources } from '#lib/core/rules/rule-sources.ts';
	import { delaysDayInfo, infoDelayOf } from '#lib/core/rules/night/info/held-info.ts';
	import { playedRules } from '#lib/features/modes/game-mode.ts';

	/**
	 * Savant information (L2, Trevor 2026-10-22): one true and one false statement worked out
	 * from the grimoire (`core/rules/savant/savant.ts`), each cycled on its own; a suggestion, never
	 * the final word. Each says whether it is true and why (L49), the Storyteller can write
	 * their own instead (L47), about the players in the room too (M17g: what they wear, where
	 * they sit), linked to a seat or a character type and marked True or False, and the eye shows them to the player like info tokens, without
	 * either (L50). "Use these" saves them as the Savant's note for today. Two panes (Trevor,
	 * 2026-10-24): what the Savant was given on earlier days, then today's to edit.
	 */
	interface Props {
		open?: boolean;
		grimoire: Grimoire;
		seatId: SeatId | undefined;
		/**
		 * Set during the night for the day that Dawn begins (Trevor, 2026-11-06: before Dawn):
		 * worked out from, and saved for, that coming day.
		 */
		ahead?: boolean;
	}

	let { open = $bindable(false), grimoire, seatId, ahead = false }: Props = $props();

	/** The game as the day these statements are for sees it: the coming day's, when ahead. */
	const game = $derived(ahead ? dayAhead(grimoire.game) : grimoire.game);
	/** The game as it stands, before and after each Dawn: what the sheet compares overnight. */
	const dawns = $derived.by(() => {
		const past = dawnGames(grimoire.open.session.log);
		return ahead ? [...past, game] : past;
	});
	const characters = $derived(grimoire.open.characters);
	/** The character whose statements these are: the seat's, as its rules ask for them. */
	const holder = $derived(seatId === undefined ? undefined : game.seats[seatId]?.characterId);
	const pool = $derived(
		seatId === undefined ? [] : savantStatements(game, seatId, characters, dawns)
	);
	const situation = $derived(
		seatId === undefined ? undefined : savantSituation(game, seatId, characters)
	);

	let mode = $state<SavantMode>('one-each');
	let lines = $state<(SavantStatement | undefined)[]>([undefined, undefined]);
	/** For a line only the Storyteller can check: whether it holds. */
	let assumed = $state([true, true]);
	/** A line the Storyteller writes: its words, or undefined for a worked-out line. */
	let own = $state<(string | undefined)[]>([undefined, undefined]);
	/** Whether a written line is true, as the Storyteller marked it; undefined until marked. */
	let marked = $state<(boolean | undefined)[]>([true, false]);
	/** A written line's link to a seat or a character type. */
	let about = $state<(SavantAbout | undefined)[]>([undefined, undefined]);
	/** Each written line as a statement the rules can pair (`typedStatement`). */
	const typed = $derived(
		[0, 1].map((i) =>
			own[i] === undefined
				? undefined
				: typedStatement(game, characters, {
						words: own[i]!,
						...(about[i] ? { about: about[i] } : {}),
						...(marked[i] === undefined ? {} : { marked: marked[i] })
					})
		)
	);
	/** A written line with words but not yet marked True or False: Use these waits on it. */
	const unmarked = $derived(
		[0, 1].some((i) => own[i] !== undefined && own[i]!.trim() !== '' && marked[i] === undefined)
	);
	let showOpen = $state(false);

	function fill(slotIndex: number, want: boolean, avoid: SavantStatement[]) {
		const next = pickStatement(pool, want, avoid);
		lines[slotIndex] = next;
		assumed[slotIndex] = want;
	}

	/** A fresh pair; a line the Storyteller wrote stays. */
	function refresh() {
		const written = [0, 1].find((i) => own[i] !== undefined);
		if (written !== undefined) {
			if (own[written === 0 ? 1 : 0] === undefined) cycle(written === 0 ? 1 : 0);
			return;
		}
		const pair = savantPair(pool, mode);
		lines = [pair[0], pair[1]];
		assumed = [0, 1].map((i) =>
			pair[i]?.truth === 'check'
				? mode === 'both-true'
					? true
					: mode === 'both-false'
						? false
						: i === 0
				: true
		);
	}

	/** Another worked-out line in a slot, in place of whatever was there. */
	function another(slotIndex: number) {
		own[slotIndex] = undefined;
		about[slotIndex] = undefined;
		cycle(slotIndex);
	}

	/** Whether a slot holds, as given. */
	function holds(slotIndex: number): boolean | undefined {
		if (own[slotIndex] !== undefined) return marked[slotIndex];
		const line = lines[slotIndex];
		return line ? holdsAsGiven(line, assumed[slotIndex]) : undefined;
	}

	function cycle(slotIndex: number) {
		const otherIndex = slotIndex === 0 ? 1 : 0;
		const written = typed[otherIndex];
		if (written) {
			const want = partnerTruth(written, mode);
			const current = lines[slotIndex];
			fill(slotIndex, want, current ? [current] : []);
			return;
		}
		const other = lines[slotIndex === 0 ? 1 : 0];
		const current = lines[slotIndex];
		const want = other
			? partnerTruth(other, mode, assumed[slotIndex === 0 ? 1 : 0])
			: mode !== 'both-false';
		fill(
			slotIndex,
			want,
			[other, current].filter((s): s is SavantStatement => s !== undefined)
		);
	}

	/** How a saved statement starts in the note, so it can be read back. */
	const prefixes = $derived([
		t('savant.noteTrue', { statement: '' }),
		t('savant.noteFalse', { statement: '' })
	]);
	/** The Savant's note for today, where Use these saves the statements. */
	const todayNote = $derived.by(() => {
		const note = game.today.entries.findLast(
			(e) => e.kind === 'note' && e.characterId === holder && e.seatId === seatId
		);
		return note?.kind === 'note' ? note : undefined;
	});

	/** What the Savant was told on earlier days, the latest first. */
	const earlier = $derived(
		seatId === undefined
			? []
			: game.pastDays
					.flatMap((log, day) =>
						log.entries.flatMap((e) =>
							e.kind === 'note' && e.characterId === holder && e.seatId === seatId
								? [{ day, ...savedStatements(e.text, prefixes) }]
								: []
						)
					)
					.filter((d) => d.statements.length > 0 || d.rest !== '')
					.reverse()
	);

	/**
	 * One Day More's Signal Failure (`infoDelay`, https://beardytas.com/garden-of-djinn/one-day-more/):
	 * the statements saved today are given tomorrow, so today the Savant is given yesterday's,
	 * marked in Earlier days with their own Show to player. Drunk or poisoned is read now, when
	 * they are given ("Droisoning only affects the receiving of information").
	 */
	const delay = $derived(
		infoDelayOf(ruleSources(game, characters, playedRules(grimoire.game.gameId)))
	);
	const delayed = $derived(
		!!delay && holder !== undefined && delaysDayInfo(game, holder, characters, delay)
	);
	const yesterday = $derived(game.pastDays.length - 1);
	const heldCards = $derived(
		(earlier.find((d) => d.day === yesterday)?.statements ?? []).map((s) => ({ title: s.words }))
	);
	let heldOpen = $state(false);

	/** Records whom the Savant went to, then deals in the mode that now applies. */
	function visit(command: Command) {
		grimoire.run(command);
		setMode(situation?.mode ?? 'one-each');
	}

	// Today's saved statements when the sheet opens (Trevor, 2026-10-24: they seemed not to
	// save, as a fresh pair was dealt each time); otherwise a new pair in the mode the rules
	// point to. Only `open` is tracked: locking or cycling must not start again.
	$effect(() => {
		if (!open) return;
		untrack(() => {
			mode = situation?.mode ?? 'one-each';
			lines = [undefined, undefined];
			const saved = todayNote ? savedStatements(todayNote.text, prefixes).statements : [];
			if (saved.length > 0) {
				own = [saved[0]?.words ?? '', saved[1]?.words ?? ''];
				marked = [saved[0]?.truth ?? true, saved[1]?.truth ?? false];
				about = [undefined, undefined];
				return;
			}
			own = [undefined, undefined];
			marked = [true, false];
			about = [undefined, undefined];
			refresh();
		});
	});

	function setMode(next: SavantMode) {
		mode = next;
		refresh();
	}

	/** The Storyteller says whether a line only they can check holds; the other follows. */
	function setAssumed(slotIndex: number, value: boolean) {
		assumed[slotIndex] = value;
		const other = slotIndex === 0 ? 1 : 0;
		if (own[other] === undefined) cycle(other);
	}

	/** Writes a slot's line, starting from the worked-out words. */
	function write(slotIndex: number) {
		const line = lines[slotIndex];
		// A blank line starts unmarked: the Storyteller marks it True or False.
		marked[slotIndex] = holds(slotIndex);
		about[slotIndex] = undefined;
		own[slotIndex] = line ? statementText(line, game, characters) : '';
	}

	/** Each line as the player hears it: no True or False, no reasons (L50). */
	const shown = $derived(
		[0, 1].flatMap((i) => {
			const words = own[i] ?? (lines[i] ? statementText(lines[i]!, game, characters) : '');
			return words.trim() === '' ? [] : [{ title: words }];
		})
	);

	/** Mark a written line True or False; the other line follows, as for a checked one. */
	function mark(slotIndex: number, value: boolean) {
		marked[slotIndex] = value;
		const other = slotIndex === 0 ? 1 : 0;
		if (own[other] === undefined) cycle(other);
	}

	/** The drop-down's value for a link: nothing, a character type or a seat. */
	const NONE = 'none';
	const aboutValue = (a: SavantAbout | undefined) =>
		!a ? NONE : 'seat' in a ? `seat:${a.seat}` : `type:${a.type}`;
	function setAbout(slotIndex: number, value: string) {
		about[slotIndex] = value.startsWith('seat:')
			? { seat: value.slice(5) }
			: value.startsWith('type:')
				? { type: value.slice(5) as CharacterType }
				: undefined;
	}
	/** Not marked, True or False: three states, so a drop-down (Trevor's UI rule). */
	const markOptions = $derived([
		{ value: NONE, label: t('savant.notMarked') },
		{ value: 'true', label: t('savant.true') },
		{ value: 'false', label: t('savant.false') }
	]);
	const ABOUT_TYPES: readonly CharacterType[] = ['demon', 'minion', 'outsider', 'townsfolk'];
	const aboutOptions = $derived([
		{ value: NONE, label: t('savant.aboutNone') },
		...ABOUT_TYPES.map((type) => ({
			value: `type:${type}`,
			label: typeLabel(type),
			group: t('savant.aboutType')
		})),
		...game.seating.map((s) => ({
			value: `seat:${s}`,
			label: seatName(game, s),
			group: t('savant.aboutSeat')
		}))
	]);

	const modeOptions = $derived([
		{ value: 'one-each' as const, label: t('savant.modeOneEach') },
		{ value: 'both-true' as const, label: t('savant.modeBothTrue') },
		{ value: 'both-false' as const, label: t('savant.modeBothFalse') }
	]);

	/** Why the mode may differ, on one line kept for it so nothing moves. */
	const why = $derived(
		situation?.impaired && holder !== undefined
			? {
					text: t(
						situation.impaired === 'drunk'
							? 'savant.drunk'
							: situation.impaired === 'poisoned'
								? 'savant.poisoned'
								: 'savant.noAbility',
						{ character: slot('character') }
					),
					characterId: holder
				}
			: situation?.storyteller && holder !== undefined
				? {
						text: t(
							situation.storyteller.lies ? 'storytellers.savantLies' : 'storytellers.savantTruth',
							{ character: slot('character') }
						),
						characterId: situation.storyteller.by
					}
				: situation?.falseBy !== undefined
					? {
							text: t('savant.falseInfo', { character: slot('character') }),
							characterId: situation.falseBy
						}
					: undefined
	);

	/** True, False, or the seats it depends on (a `seats` slot, drawn as their badges). */
	function truthLabel(s: SavantStatement): string {
		if (s.truth === 'either') return t('savant.dependsOn', { seats: slot('seats') });
		return s.truth === 'true' ? t('savant.true') : t('savant.false');
	}

	function save() {
		if (seatId === undefined || holder === undefined) return;
		const given = [0, 1].flatMap((i) => {
			const line = lines[i];
			const words = own[i] ?? (line ? statementText(line, game, characters) : '');
			if (words.trim() === '') return [];
			return [t(holds(i) ? 'savant.noteTrue' : 'savant.noteFalse', { statement: words.trim() })];
		});
		if (given.length === 0) return;
		const existing = todayNote;
		const ok = existing
			? grimoire.run({
					type: 'EditDayNote',
					entryId: existing.entryId,
					text: noteText(existing.text, given, prefixes),
					...(existing.guesses ? { guesses: existing.guesses } : {})
				})
			: grimoire.run({
					type: 'DayNote',
					characterId: holder,
					seatId,
					text: noteText('', given),
					...(ahead ? { forComingDay: true } : {})
				});
		if (ok) open = false;
	}
</script>

<Dialog
	bind:open
	size="full"
	title={seatId === undefined
		? t('savant.title')
		: // eslint-disable-next-line grim/names-as-badges -- the accessible name; the heading shows the badge
			t('savant.titleSeat', { seat: seatLabel(game, seatId) })}
	pinAside={false}
>
	{#snippet heading()}{#if seatId === undefined}{t('savant.title')}{:else}<Sentence
				text={t('savant.titleSeat', { seat: slot('seat') })}
				>{#snippet fill()}<PlayerBadge name={seatName(game, seatId)} />{/snippet}</Sentence
			>{/if}{/snippet}
	{#snippet headActions()}
		<IconButton
			icon="showToPlayer"
			label={t('savant.show')}
			disabled={shown.length === 0}
			onclick={() => (showOpen = true)}
		/>
		<AidMenu aid="savantInfo" />
	{/snippet}
	{#snippet aside()}<section aria-label={t('savant.earlier')}>
			<h3 class="pane-title">{t('savant.earlier')}</h3>
			{#if earlier.length === 0}
				<NoneState />
			{:else}
				<ol class="earlier" data-testid="savant-earlier">
					{#each earlier as given, k (k)}
						{@const giveToday = delayed && given.day === yesterday}
						<li data-testid={giveToday ? 'savant-held' : undefined}>
							<h4>
								{given.day === 0 ? nightLabel(1) : dayLabel(given.day)}
								{#if giveToday}<span class="give">{t('savant.giveToday')}</span>{/if}
							</h4>
							{#each given.statements as statement, j (j)}
								<p class="given">
									<span class="given-truth" data-truth={statement.truth ? 'true' : 'false'}
										>{statement.truth ? t('savant.true') : t('savant.false')}</span
									>
									{statement.words}
								</p>
							{/each}
							{#if given.rest}<p class="rest">{given.rest}</p>{/if}
							{#if giveToday}
								<p class="held-show">
									{#if situation?.impaired}<span class="rest" data-testid="savant-held-impaired"
											>{t('savant.heldImpaired')}</span
										>{/if}
									<IconButton
										icon="showToPlayer"
										label={t('savant.showHeld')}
										disabled={heldCards.length === 0}
										onclick={() => (heldOpen = true)}
									/>
								</p>
							{/if}
						</li>
					{/each}
				</ol>
			{/if}
		</section>{/snippet}
	<div class="savant">
		<h3 class="pane-title">{t('savant.today')}</h3>
		{#if delayed}<p class="why" data-testid="savant-kept">
				{t('savant.keptForTomorrow')}
			</p>{/if}
		<!-- Two Storytellers (the Knaves): whom the Savant went to sets the mode. Before Dawn they
		     haven't been yet. -->
		{#if seatId !== undefined && !ahead}
			<StorytellerVisit
				{game}
				{characters}
				{seatId}
				seatLabel={// eslint-disable-next-line grim/names-as-badges -- the group's accessible name only
				seatLabel(game, seatId)}
				run={visit}
			/>
		{/if}
		<Select
			label={t('savant.mode')}
			value={mode}
			options={modeOptions}
			onChange={(v: SavantMode) => setMode(v)}
		/>
		<!-- Kept for the reason line, so the statements never move (Trevor's no-reflow rule). -->
		<p class="why" data-testid="savant-why">
			{#if why}<Sentence text={why.text}
					>{#snippet fill()}<CharacterPiece
							template="badge"
							characterId={why.characterId}
							character={characters.get(why.characterId)}
						/>{/snippet}</Sentence
				>{/if}
		</p>

		{#each [0, 1] as i (i)}
			{@const line = lines[i]}
			{@const written = own[i] !== undefined}
			<section
				class="line"
				aria-label={t('savant.statement', { number: i + 1 })}
				data-testid="savant-line"
			>
				<IconButton
					icon="edit"
					label={t('savant.write', { number: i + 1 })}
					aria-pressed={written}
					disabled={written}
					onclick={() => write(i)}
				/>
				<div class="words">
					{#if written}
						<TextField
							label={t('savant.writeField', { number: i + 1 })}
							hideLabel
							bind:value={own[i]}
						/>
					{:else}
						<p class="sentence">
							{#if line}
								{@render parts(line.parts)}
							{:else}<NoneState inline />
							{/if}
						</p>
					{/if}
					<p class="truth">
						{#if written}
							<span
								class="mark"
								data-truth={marked[i] === undefined ? 'unknown' : marked[i] ? 'true' : 'false'}
								><Select
									label={t('savant.mark', { number: i + 1 })}
									hideLabel
									value={marked[i] === undefined ? NONE : marked[i] ? 'true' : 'false'}
									options={markOptions}
									onChange={(v: string) =>
										v === NONE ? (marked[i] = undefined) : mark(i, v === 'true')}
								/></span
							>
							<Select
								label={t('savant.about', { number: i + 1 })}
								hideLabel
								value={aboutValue(about[i])}
								options={aboutOptions}
								onChange={(v: string) => setAbout(i, v)}
							/>
							{#each typed[i]?.why ?? [] as reason, j (j)}
								<span class="why-part" data-testid="savant-why-part">{@render parts(reason)}</span>
							{/each}
						{:else if line?.truth === 'check'}
							<Chip pressed={assumed[i]} onclick={() => setAssumed(i, !assumed[i])}
								>{assumed[i] ? t('savant.checkTrue') : t('savant.checkFalse')}</Chip
							>
						{:else if line}
							<span class="verdict" data-truth={line.truth}
								><Sentence text={truthLabel(line)}
									>{#snippet fill()}{#each line.truth === 'either' ? line.dependsOn : [] as x, k (k)}{k >
											0
												? ', '
												: ''}<PlayerBadge name={seatName(game, x)} />{/each}{/snippet}</Sentence
								></span
							>
							{#each line.why as reason, j (j)}
								<span class="why-part" data-testid="savant-why-part"
									>{@render parts(reason)}{#if j < line.why.length - 1};{/if}</span
								>
							{/each}
						{/if}
					</p>
				</div>
				<IconButton
					icon="random"
					label={t('savant.another', { number: i + 1 })}
					disabled={pool.length === 0}
					onclick={() => another(i)}
				/>
			</section>
		{/each}
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={save}
			confirmLabel={t('savant.use')}
			disabled={shown.length === 0 || unmarked}
		/>
	{/snippet}
	<ShowToPlayer bind:open={showOpen} cards={shown} />
	<ShowToPlayer bind:open={heldOpen} cards={heldCards} />
</Dialog>

{#snippet parts(
	list: readonly SavantPart[]
)}{#each list as part, j (j)}{#if 'text' in part}{part.text}{:else if 'seat' in part}<PlayerBadge
				name={seatName(game, part.seat)}
			/>{:else if 'character' in part}<CharacterPiece
				template="badge"
				characterId={part.character}
				character={characters.get(part.character)}
			/>{:else if 'type' in part}{typeLabel(part.type)}{:else}{part.number}{/if}{/each}{/snippet}

<style>
	.savant {
		display: grid;
		gap: var(--space-3);
	}
	.pane-title {
		margin: 0;
		font-size: 1rem;
		color: var(--heading);
	}
	/* Earlier days as rows with lines between, not bordered cards (Trevor's UI rules). */
	.earlier {
		margin: var(--space-2) 0 0;
		padding: 0;
		list-style: none;
	}
	.earlier > li {
		display: grid;
		gap: var(--space-1);
		padding: var(--space-2) 0;
		border-top: var(--card-border);
	}
	.earlier h4 {
		margin: 0;
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
	.given,
	.rest {
		margin: 0;
	}
	.given-truth {
		margin-right: var(--space-1);
		font-weight: 600;
	}
	.give {
		margin-left: var(--space-2);
		font-weight: 600;
		color: var(--heading);
	}
	.held-show {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		margin: 0;
	}
	.rest {
		white-space: pre-line;
		color: var(--on-surface-muted);
	}
	.why {
		margin: 0;
		min-height: 1.5em;
		color: var(--on-surface-muted);
	}
	.line {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: start;
		gap: var(--space-2);
		padding: var(--space-2);
		border: var(--card-border);
		border-radius: var(--radius-md);
	}
	.words {
		display: grid;
		gap: var(--space-1);
	}
	.sentence {
		margin: 0;
		/* Two lines kept, so a shorter statement moves nothing. */
		min-height: 3em;
	}
	/* The verdict, then why; two lines kept so a shorter reason moves nothing. */
	.truth {
		margin: 0;
		min-height: max(var(--tap-target), 3em);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--space-2);
		color: var(--on-surface-muted);
	}
	.verdict {
		font-weight: 600;
	}
	[data-truth='true'] {
		color: var(--good-text);
	}
	[data-truth='false'] {
		color: var(--evil-text);
	}
</style>
