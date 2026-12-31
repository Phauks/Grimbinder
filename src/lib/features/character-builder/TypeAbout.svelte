<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { teamTone, typeTone } from '#lib/core/data/character-type.ts';
	import { dealtRange } from '#lib/core/data/ruleset/ports.ts';
	import type { Ruleset, TypeRule } from '#lib/core/data/ruleset/types.ts';
	import { typeAbout } from '#lib/core/rules/glossary.ts';
	import { typeCountRange } from '#lib/core/rules/setup/distribution.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AlignmentPill from '#lib/features/board/AlignmentPill.svelte';
	import { teamWins } from '#lib/features/modes/win-words.ts';

	/**
	 * What the chosen character type is, under the Character type drop-down (Trevor, 2026-12-23:
	 * "when selecting character type, should show details", card A): what its characters are for,
	 * their team, when it wins and how many a game has, all from the game's own file. Every type's
	 * card shares one place, the others unseen, so it is as tall as the tallest and choosing a type
	 * moves nothing.
	 */
	interface Props {
		ruleset: Ruleset;
		type: string;
	}

	let { ruleset, type }: Props = $props();

	const host = $derived(ruleset.terms.host);

	const teamOf = (rule: TypeRule) => ruleset.alignments.find((a) => a.id === rule.alignment);

	/** When its team wins; undefined for a rule beside the game, and a team with no win of its own. */
	function wins(rule: TypeRule): string | undefined {
		if (rule.role === 'joins') return t('character-builder.type.winsWithTeam');
		const team = teamOf(rule);
		return team && (teamWins(ruleset, team) || undefined);
	}

	function howMany(rule: TypeRule): string {
		const { min, max } = dealtRange(ruleset);
		if (rule.role === 'rule') return t('character-builder.type.added', { host });
		if (rule.role === 'joins') return t('character-builder.type.joins', { max });
		const range = typeCountRange(ruleset, rule.id);
		if (!range) return t('character-builder.type.picked', { host });
		const { least, most } = range;
		if (most === 0) return t('character-builder.type.notDealt', { host });
		return least === most
			? t('character-builder.type.always', { count: most })
			: t('character-builder.type.range', { least, most, min, max });
	}
</script>

<div class="types" data-testid="type-about">
	{#each ruleset.types as rule (rule.id)}
		{@const team = teamOf(rule)}
		{@const win = wins(rule)}
		{@const about = typeAbout(ruleset, rule.id)}
		<div class="type" class:unseen={rule.id !== type} data-tone={typeTone(rule.id, ruleset)}>
			{#if about}<p>{about}</p>{/if}
			<dl>
				<dt>{t('character-builder.type.team')}</dt>
				<dd>
					{#if team}
						<AlignmentPill alignment={team.id} text={team.name} tone={teamTone(team.id, ruleset)} />
					{:else if rule.role === 'rule'}
						<NoneState inline />
					{:else}
						{t('character-builder.type.teamPicked', { host })}
					{/if}
				</dd>
				<dt>{t('character-builder.type.wins')}</dt>
				<dd>
					{#if win}{win}{:else}<NoneState inline />{/if}
				</dd>
				<dt>{t('character-builder.type.count')}</dt>
				<dd>{howMany(rule)}</dd>
			</dl>
		</div>
	{/each}
</div>

<style>
	.types {
		display: grid;
	}
	.type {
		--tone: var(--accent);
		grid-area: 1 / 1;
		display: grid;
		align-content: start;
		gap: var(--space-2);
		padding: var(--space-3);
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--tone) 18%, var(--surface-raised));
		/* colour-ok: a wash of the type's own colour, set below */
		overflow-wrap: anywhere;
	}
	.unseen {
		visibility: hidden;
	}
	.type[data-tone='good'] {
		--tone: var(--good);
	}
	.type[data-tone='evil'] {
		--tone: var(--evil);
	}
	.type[data-tone^='team-'] {
		--tone: var(--team);
	}
	.type[data-tone='traveller'] {
		--tone: var(--traveller);
	}
	.type[data-tone='fabled'] {
		--tone: var(--fabled);
	}
	.type[data-tone='loric'] {
		--tone: var(--loric);
	}
	p,
	dl,
	dd {
		margin: 0;
	}
	dl {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-1) var(--space-3);
		font-size: 0.9rem;
	}
	dt {
		color: var(--on-surface-muted);
	}
</style>
