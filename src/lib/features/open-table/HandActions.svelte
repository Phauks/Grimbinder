<script lang="ts">
	import { PILE_PLACES, type PilePlace } from '#lib/core/open-table/pile-use.ts';
	import type { OwnPiece } from '#lib/core/open-table/pieces.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import MoveTo from './MoveTo.svelte';
	import PieceTop from './PieceTop.svelte';

	/** What can be done with the chosen piece of this person's own hand. */
	interface Props {
		piece: OwnPiece;
		titled?: boolean;
		disabled: boolean;
		/** There is a draw pile it can go back to. */
		canDraw: boolean;
		onplay: (down: boolean) => void;
		onsend: (to: PilePlace) => void;
		/** Opens it up close. */
		onread: () => void;
	}
	let { piece, titled = false, disabled, canDraw, onplay, onsend, onread }: Props = $props();
</script>

<div class="piece" data-testid="hand-actions">
	<PieceTop {onread} {piece} {titled} about={t('open-table.hand')} />
	<div class="actions">
		<Button icon="show" {disabled} onclick={() => onplay(false)}>{t('open-table.playUp')}</Button>
		<Button icon="hide" {disabled} onclick={() => onplay(true)}>{t('open-table.playDown')}</Button>
	</div>
	<MoveTo
		places={PILE_PLACES}
		can={(to) => !disabled && (canDraw || to === 'discard' || to === 'removed')}
		onmove={onsend}
	/>
</div>

<style>
	.piece {
		display: grid;
		gap: var(--space-3);
	}
	.actions {
		display: grid;
		gap: var(--space-2);
	}
</style>
