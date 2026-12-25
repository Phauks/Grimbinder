<script lang="ts">
	import { filled } from '#lib/core/data/fill-spec.ts';
	import type { CountRules, DealSetup } from '#lib/core/data/ruleset/deal-counts.ts';
	import { FREE_SETUP, SETUP_CHOICE } from '#lib/core/data/ruleset/parts/setup.ts';
	import { partsAsPlayed } from '#lib/core/data/ruleset/read.ts';
	import { withPlayerRange } from '#lib/core/modes/table-edit.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Designer } from '../designer.svelte.ts';
	import DealingPiece from './DealingPiece.svelte';

	/** How a game on the board is dealt: its `setup` part, as the file or its game has it. */
	interface Props {
		designer: Designer;
		/** The part as it stands; `undefined` for a game that hasn't said. */
		value: unknown;
		onChange: (setup: DealSetup) => void;
	}
	let { designer, value, onChange }: Props = $props();

	/** The most players the lists offer, past every bundled game. */
	const MOST = 30;

	const setup = $derived<DealSetup>(value === undefined ? FREE_SETUP : filled(SETUP_CHOICE, value));
	const parts = $derived(partsAsPlayed(designer.gameParts, designer.baseGame?.parts));
	const game = $derived({ types: parts.types ?? [], alignments: parts.alignments ?? [] });
</script>

<DealingPiece
	{designer}
	{setup}
	{game}
	least={1}
	most={Math.max(MOST, setup.max)}
	host={parts.terms?.host ?? t('modes.designer.aHost')}
	onPlayers={(min, max) => onChange(withPlayerRange(setup, min, max))}
	onCounts={(counts: CountRules) => onChange({ ...setup, counts })}
/>
