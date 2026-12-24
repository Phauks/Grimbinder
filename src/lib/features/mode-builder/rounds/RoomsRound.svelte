<script lang="ts">
	import type { TeamTone } from '#lib/core/data/character-type.ts';
	import { teamTone } from '#lib/core/data/character-type.ts';
	import { MOST_PLAYERS } from '#lib/core/data/ruleset/read-rooms.ts';
	import {
		canAddPlan,
		canAddRound,
		canAddRow,
		canRemoveRound,
		deciderChoices,
		rowRange,
		withColourFrom,
		withDecider,
		withHostages,
		withNewPlan,
		withNewRound,
		withNewRow,
		withoutPlan,
		withoutRound,
		withoutRow,
		withPlanFrom,
		withRoomsPlayers,
		withRoundSeconds,
		withRowFrom
	} from '#lib/core/two-rooms/edit.ts';
	import { cardOf, planFrom } from '#lib/core/two-rooms/rules.ts';
	import ClockInputs from '#lib/features/one-night/ClockInputs.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import DealingPiece from '../dealing/DealingPiece.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import SlotTrack from '../table/SlotTrack.svelte';
	import SpacePanel from '../table/SpacePanel.svelte';
	import { changeRooms } from './round-games.ts';
	import { planShown, playersShown, type RoomsShown } from './rooms-screens.ts';
	import { roundOf } from './round-screens.ts';

	/**
	 * The rounds of a game of two rooms: who can play, how many rounds the host may choose, and
	 * each round of the chosen one drawn as its two rooms, tapped to change how long it lasts and
	 * how many go over. The end says who decides the game.
	 */
	let { designer }: { designer: Designer } = $props();

	/** Enough for the two who decide the game and one more on each side (`read-rooms.ts`). */
	const LEAST = 4;
	/** As many as a room sends: more than half a big table's room is no longer an exchange. */
	const HOSTAGES_MOST = 10;
	/** Dots drawn in a room: the ones who go over stand out among them. */
	const DOTS = 5;
	const PATH = 'game.rooms';

	const shown = $derived<RoomsShown | undefined>(
		designer.round?.kind === 'rooms' ? designer.round : undefined
	);
	const change = (to: Parameters<typeof changeRooms>[1]) => changeRooms(designer, to);
</script>

{#snippet dots(over: number)}
	<span class="dots">
		{#each { length: Math.max(DOTS, over) }, n (n)}<i class:over={n < over}></i>{/each}
	</span>
{/snippet}

{#if shown}
	{@const { game } = shown}
	{@const plans = game.rooms.plans}
	{@const at = Math.min(shown.plan, plans.length - 1)}
	{@const plan = planShown(shown)}
	{@const { screens } = roundOf({ kind: 'rooms', ...shown })}
	{@const picked = Math.max(
		0,
		screens.findIndex(({ id }) => id === designer.screen)
	)}
	{@const now = screens[picked]}
	{@const isRound = !!plan && picked < plan.seconds.length}
	{@const tone = (id: string): TeamTone | undefined => teamTone(cardOf(game, id)?.alignment, game)}

	<DealingPiece
		{designer}
		setup={game.setup}
		game={{ alignments: [], types: [] }}
		least={LEAST}
		most={MOST_PLAYERS}
		onPlayers={(min, max) => change((g) => withRoomsPlayers(g, min, max))}
	/>
	<BuilderRow
		label={t('two-rooms.rounds')}
		name="plans"
		path="{PATH}.plans"
		wide
		onGuide={() => designer.guideTo(`${PATH}.plans`)}
	>
		<div class="line">
			<Select
				label={t('rooms-designer.length')}
				value={String(at)}
				options={plans.map((p, i) => ({
					value: String(i),
					label: t('rooms-designer.roundCount', { count: p.seconds.length })
				}))}
				onChange={(i) => (designer.plan = Number(i))}
				testid="rooms-plan"
			/>
			<NumberSelect
				label={t('rooms-designer.lengthFrom')}
				min={game.setup.min}
				max={game.setup.max}
				value={plan ? planFrom(game, plan) : game.setup.min}
				format={(count) => t('table-designer.players', { count })}
				disabled={at === 0}
				onchange={(from) => change((g) => withPlanFrom(g, at, from))}
				testid="rooms-plan-from"
			/>
			<DeleteButton
				label={t('rooms-designer.removeLength')}
				disabled={at === 0}
				onclick={() => {
					change((g) => withoutPlan(g, at));
					designer.plan = at - 1;
				}}
			/>
			<Button
				icon="add"
				disabled={!canAddPlan(game)}
				onclick={() => {
					change(withNewPlan);
					designer.plan = plans.length;
				}}
			>
				{t('rooms-designer.addLength')}
			</Button>
		</div>
	</BuilderRow>
	<BuilderRow
		label={t('rooms-designer.inRooms')}
		name="rooms"
		path={PATH}
		wide
		onGuide={() => designer.guideTo(PATH)}
	>
		<div class="rounds">
			<SlotTrack
				title={t('rooms-designer.trackTitle', {
					count: plan?.seconds.length ?? 0,
					players: String(playersShown(shown))
				})}
				count={screens.length}
				{picked}
				onPick={(i) => (designer.screen = screens[i]?.id)}
				shape="screens"
				testid="rooms-screens"
			>
				{#snippet head()}
					<Button
						icon="add"
						disabled={!canAddRound(game, at)}
						onclick={() => change((g) => withNewRound(g, at))}
					>
						{t('rooms-designer.addRound')}
					</Button>
				{/snippet}
				{#snippet slot(i)}
					{@const screen = screens[i]}
					{#if screen?.rooms}
						<b class="title"><Icon name={screen.icon} /> {screen.title}</b>
						{#if screen.clock}<span class="clock">{screen.clock}</span>{/if}
						<!-- A drawing: the line under it says what it shows. -->
						<span class="rooms" aria-hidden="true">
							{#if 'over' in screen.rooms}
								{@const { over } = screen.rooms}
								<span class="room"
									><small>{t('two-rooms.room', { number: 1 })}</small>{@render dots(over)}</span
								>
								<span class="room"
									><small>{t('two-rooms.room', { number: 2 })}</small>{@render dots(over)}</span
								>
							{:else}
								<span class="room">
									<small>{t('rooms-designer.sameRoom')}</small>
									{#each screen.rooms.meet as id (id)}
										<em data-team={tone(id)}>{cardOf(game, id)?.one}</em>
									{/each}
								</span>
							{/if}
						</span>
						<small>{screen.small}</small>
					{/if}
				{/snippet}
			</SlotTrack>
			{#if now}
				<SpacePanel title={now.title}>
					{#if isRound}
						<div class="clocks">
							<ClockInputs
								seconds={plan.seconds[picked] ?? 0}
								onChange={(seconds) => change((g) => withRoundSeconds(g, at, picked, seconds))}
							/>
							<DeleteButton
								label={t('rooms-designer.removeRound')}
								disabled={!canRemoveRound(game, at)}
								onclick={() => change((g) => withoutRound(g, at, picked))}
							/>
						</div>
						<div class="sizes" role="group" aria-label={t('rooms-designer.hostages')}>
							<b>{t('rooms-designer.hostages')}</b>
							{#each plan.hostages as row, n (n)}
								<div class="size">
									<NumberSelect
										label={t('rooms-designer.from')}
										{...rowRange(game, at, n)}
										value={row.from}
										format={(count) => t('table-designer.players', { count })}
										disabled={n === 0}
										onchange={(from) => change((g) => withRowFrom(g, at, n, from))}
										testid="rooms-from-{n}"
									/>
									<NumberSelect
										label={t('rooms-designer.sends')}
										min={1}
										max={HOSTAGES_MOST}
										value={row.each[picked] ?? 1}
										onchange={(count) => change((g) => withHostages(g, at, n, picked, count))}
										testid="rooms-sends-{n}"
									/>
									<DeleteButton
										label={t('rooms-designer.removeSize')}
										disabled={n === 0}
										onclick={() => change((g) => withoutRow(g, at, n))}
									/>
								</div>
							{/each}
							<div>
								<Button
									icon="add"
									disabled={!canAddRow(game, at)}
									onclick={() => change((g) => withNewRow(g, at))}
								>
									{t('rooms-designer.addSize')}
								</Button>
							</div>
						</div>
					{:else}
						<div class="fields">
							{#each ['seek', 'hide'] as const as which (which)}
								<Select
									label={t(`rooms-designer.meet.${which}`)}
									value={game.rooms.meet[which]}
									options={deciderChoices(game, which).map(({ id, one }) => ({
										value: id,
										label: one || id
									}))}
									onChange={(id) => change((g) => withDecider(g, which, id))}
									testid="rooms-{which}"
								/>
							{/each}
							<Select
								label={t('rooms-designer.colourFrom')}
								value={String(game.rooms.colourFrom ?? '')}
								options={[
									{ value: '', label: t('rooms-designer.never') },
									...Array.from({ length: game.setup.max - game.setup.min + 1 }, (_, i) => ({
										value: String(game.setup.min + i),
										label: t('rooms-designer.fromPlayers', { count: String(game.setup.min + i) })
									}))
								]}
								onChange={(from) =>
									change((g) => withColourFrom(g, from ? Number(from) : undefined))}
								testid="rooms-colour"
							/>
						</div>
					{/if}
				</SpacePanel>
			{/if}
		</div>
	</BuilderRow>
{/if}

<style>
	.rounds,
	.sizes {
		display: grid;
		gap: var(--space-3);
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-2);
	}
	/* The bin keeps to the row's end, so every size lines up. */
	.size {
		display: grid;
		grid-template-columns: minmax(8.6rem, 11rem) minmax(4.5rem, 11rem) auto;
		justify-content: start;
		align-items: end;
		gap: var(--space-2);
	}
	.clocks {
		display: grid;
		grid-template-columns: minmax(0, 22.5rem) auto;
		justify-content: start;
		align-items: end;
		gap: var(--space-2);
	}
	.title {
		display: flex;
		align-items: center;
		gap: 0.3rem;
	}
	.clock {
		color: var(--accent);
		font-size: 1.35rem;
		font-variant-numeric: tabular-nums;
	}
	.rooms {
		display: flex;
		gap: 0.3rem;
		width: 100%;
	}
	.room {
		flex: 1;
		display: grid;
		align-content: center;
		justify-items: center;
		gap: 0.3rem;
		min-width: 0;
		min-height: 4.4rem;
		padding: 0.35rem 0.2rem;
		border: 0.1rem solid var(--on-surface-muted);
		border-radius: 0.5rem;
		background: var(--surface-raised);
		font-size: 0.75rem;
	}
	.dots {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.2rem;
	}
	.dots i {
		width: 0.65rem;
		height: 0.65rem;
		border-radius: 50%;
		background: var(--on-surface-muted);
		opacity: 0.55;
	}
	.dots .over {
		background: var(--accent);
		opacity: 1;
	}
	em {
		max-width: 100%;
		padding: 0.15rem 0.5rem;
		border-radius: 1rem;
		background: var(--on-surface-muted);
		color: var(--surface);
		font-style: normal;
		font-weight: 700;
		overflow-wrap: anywhere;
	}
	em[data-team='good'] {
		background: var(--good);
		color: var(--on-good);
		forced-color-adjust: none;
	}
	em[data-team='evil'] {
		background: var(--evil);
		color: var(--on-evil);
		forced-color-adjust: none;
	}
	em[data-team^='team-'] {
		background: var(--team);
		color: var(--on-team);
		forced-color-adjust: none;
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
		align-items: end;
		gap: var(--space-3);
	}
</style>
