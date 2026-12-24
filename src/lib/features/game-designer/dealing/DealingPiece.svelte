<script lang="ts">
	import { teamTone, type TeamedTypes } from '#lib/core/data/character-type.ts';
	import {
		misdealt,
		type CountRule,
		type CountRules,
		type DealSetup
	} from '#lib/core/data/ruleset/deal-counts.ts';
	import type { Word } from '#lib/core/data/ruleset/types.ts';
	import type { TypeRole } from '#lib/core/data/ruleset/parts/types.ts';
	import { hostPicks, tableShown, withCountRule } from '#lib/core/modes/table-edit.ts';
	import { gameDealtTypes } from '#lib/core/rules/setup/distribution.ts';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import SetupTable from '#lib/features/setup/SetupTable.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import CountRuleDialog from './CountRuleDialog.svelte';
	import { ruleWords } from './rule-words.ts';

	/**
	 * How many of each character type a table is dealt (Trevor picked a rule for each type,
	 * 2026-12-23): the fewest and most players, each type's rule in words, tapped to change, and
	 * the table they work out to. Tapping a player count there shows How it plays at it.
	 */
	interface Props {
		designer: Designer;
		setup: DealSetup;
		/** The game's types and teams. */
		game: Pick<TeamedTypes, 'alignments'> & {
			readonly types: readonly (TeamedTypes['types'][number] &
				Word & { readonly role?: TypeRole })[];
		};
		/** The fewest and most players a table may have. */
		least: number;
		most: number;
		onPlayers: (min: number, max: number) => void;
		/** Left out for a game whose counts are set elsewhere (the cards of a one night game). */
		onCounts?: (counts: CountRules) => void;
		/** Who picks a number within a range; none in a game the app deals itself. */
		host?: string;
		/** A type whose count the rules set. */
		fixed?: string;
	}
	let { designer, setup, game, least, most, onPlayers, onCounts, host, fixed }: Props = $props();

	const { min, max } = $derived(setup);
	/** With no rules the host picks every count, which is a rule too. */
	const dealing = $derived<DealSetup>(
		setup.counts ? setup : { ...setup, counts: hostPicks(gameDealtTypes(game), max) }
	);
	const counts = $derived(dealing.counts ?? {});
	const types = $derived(
		gameDealtTypes(game).flatMap((id) => game.types.find((type) => type.id === id) ?? [])
	);
	const players = $derived(tableShown({ setup }, designer.players));
	const wrong = $derived(misdealt(dealing));
	const words = (rule: CountRule | undefined) =>
		setup.counts
			? ruleWords(rule, host ?? '')
			: t('deal-designer.rule.pickAny', { host: host ?? '' });

	/** The first rule set leaves another type everyone else, so every table is dealt in full. */
	function change(type: string, rule: CountRule) {
		if (setup.counts) return onCounts?.(withCountRule(setup, type, rule));
		const others = types.filter(({ id }) => id !== type);
		const rest = rule.kind === 'rest' ? undefined : others[0]?.id;
		onCounts?.({
			...counts,
			[type]: rule,
			...(rest === undefined ? {} : { [rest]: { kind: 'rest' } })
		});
	}

	let editing = $state<string>();
	let open = $state(false);
	const guide = (name: string) => () => designer.guideTo(`game.setup.${name}`);
	const format = (count: number) => t('modes.designer.playerCount', { count });
</script>

{#snippet table(down: boolean)}
	<SetupTable
		{down}
		{players}
		ruleset={{ ...game, setup: dealing }}
		onPick={(n) => (designer.players = n)}
	/>
{/snippet}

<div class="ends">
	<BuilderRow
		label={modeLabel('field', 'min')}
		name="min"
		path="game.setup.min"
		onGuide={guide('min')}
	>
		<NumberSelect
			label={modeLabel('field', 'min')}
			hideLabel
			min={least}
			{max}
			value={min}
			{format}
			onchange={(n) => onPlayers(n, max)}
		/>
	</BuilderRow>
	<BuilderRow
		label={modeLabel('field', 'max')}
		name="max"
		path="game.setup.max"
		onGuide={guide('max')}
	>
		<NumberSelect
			label={modeLabel('field', 'max')}
			hideLabel
			{min}
			max={most}
			value={max}
			{format}
			onchange={(n) => onPlayers(min, n)}
		/>
	</BuilderRow>
</div>
{#if onCounts}
	<BuilderRow
		label={t('deal-designer.each')}
		name="counts"
		path="game.setup.counts"
		wide
		onGuide={guide('counts')}
	>
		<ul class="rules" data-testid="deal-rules">
			{#each types as type (type.id)}
				{@const rule = words(counts[type.id])}
				<li data-team={teamTone(type.alignment, game)}>
					<button
						type="button"
						data-rule={type.id}
						disabled={type.id === fixed}
						aria-label={t('deal-designer.edit', { types: type.many || type.id, rule })}
						onclick={() => {
							editing = type.id;
							open = true;
						}}
					>
						<b>{type.many || type.id}</b>
						<span>{rule}</span>
						<Icon name="edit" />
					</button>
				</li>
			{/each}
		</ul>
	</BuilderRow>
	<BuilderRow label={t('deal-designer.table')} wide>
		<div class="across" style:--columns={max - min + 1}>{@render table(false)}</div>
		<div class="down">{@render table(true)}</div>
		<p class="sum" data-warn={wrong ? '' : undefined} data-testid="deal-sum">
			<Icon name={wrong ? 'warning' : 'check'} />
			{wrong ? t('deal-designer.wrong', wrong) : t('deal-designer.full')}
		</p>
	</BuilderRow>
{/if}

{#if editing !== undefined && onCounts}
	{@const type = editing}
	<CountRuleDialog
		bind:open
		{type}
		types={types.find((each) => each.id === type)?.many || type}
		setup={dealing}
		{players}
		{host}
		onChange={(rule) => change(type, rule)}
	/>
{/if}

<style>
	.ends {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3);
	}
	.rules {
		margin: 0;
		padding: 0;
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		overflow: hidden;
		list-style: none;
	}
	li + li {
		border-top: 1px solid var(--border); /* px-ok: hairline */
	}
	li {
		--team-name: var(--team-text, var(--heading));
	}
	/* A team whose file gives it no colour. */
	li:not([data-team]) {
		--team: var(--accent);
	}
	li[data-team='good'] {
		--team: var(--good);
		--team-name: var(--good-text);
	}
	li[data-team='evil'] {
		--team: var(--evil);
		--team-name: var(--evil-text);
	}
	.rules button {
		display: grid;
		grid-template-columns: 9rem minmax(0, 1fr) auto;
		align-items: center;
		gap: 0 var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-2) var(--space-3);
		border: 0;
		border-inline-start: 0.25rem solid var(--team);
		background: var(--surface-raised);
		color: inherit;
		font: inherit;
		font-family: var(--font-control);
		text-align: start;
		cursor: pointer;
	}
	.rules button:disabled {
		cursor: default;
	}
	.rules button:disabled :global(svg) {
		visibility: hidden;
	}
	.rules b {
		color: var(--team-name);
		overflow-wrap: anywhere;
	}
	/* Many player counts scroll sideways, each wide enough for a pick ("10–12"). */
	.across {
		overflow-x: auto;
	}
	.across :global(.setup-table) {
		min-width: calc(6.5em + var(--columns) * 3.2em);
	}
	.down {
		display: none;
	}
	.sum {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: var(--space-2) 0 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.sum[data-warn] {
		color: var(--evil-text);
	}
	/* A narrow editor: the rule under the type's name, and a line per player count. */
	@container builder (max-width: 30rem) {
		.rules button {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.rules span {
			grid-row: 2;
			font-size: 0.9rem;
		}
		.rules button :global(svg) {
			grid-row: 1 / 3;
			grid-column: 2;
		}
		.across {
			display: none;
		}
		.down {
			display: block;
		}
	}
</style>
