<!--
	The token in hand on the Storyteller's board (Trevor, 2026-10-30: a token from the bank or
	the board is selected the same way): its pill over the board's foot, above the bank's
	handle (rendered inside the bank), with its ⋯ and ×; a tap on the token opens its own dialog. While it is held, a tap
	on the board drops it there as a drag let go there does: a seat, a Fabled or Loric,
	"+ New token", the bank (a board token goes back), or an open spot in loose mode.
-->
<script lang="ts">
	import {
		isNumberSymbol,
		numberSymbol,
		scriptCharacterIds,
		symbolNumber,
		type Reminder,
		type SeatId
	} from '#lib/core/model/index.ts';
	import { bankView } from '#lib/features/board/bank-items.ts';
	import BoardReminder from '#lib/features/board/BoardReminder.svelte';
	import { reminderPlacing } from '#lib/features/grimoire/board.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import type { TrayGestures } from '#lib/features/board/tray-gestures.svelte.ts';
	import ReminderInHand from '#lib/features/board/ReminderInHand.svelte';
	import GenericLookDialog from './GenericLookDialog.svelte';
	import HeldTokenPick from './HeldTokenPick.svelte';
	import { dropOnTap, heldTokenActions, placedTokenActions } from './reminder-in-hand.ts';
	import { isGeneric, onBoard, placedLook } from '#lib/features/board/reminders.ts';

	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { ReminderLabel } from '#lib/core/data/index.ts';

	interface Props {
		grimoire: Grimoire;
		/** The bank's, shared with a player's tray (tray-gestures.svelte.ts). */
		gestures: TrayGestures;
		board: HTMLElement | undefined;
		/** Marks the seats for a board token in hand. */
		onHints: (hints: { seats: SeatId[]; reminder?: Reminder }) => void;
	}

	let { grimoire, gestures, board, onHints }: Props = $props();
	const hand = $derived(gestures.hand);

	const characters = $derived(grimoire.open.characters);
	const game = $derived(grimoire.game);
	const placed = $derived.by(() => {
		const held = hand.held;
		if (held?.kind !== 'placed') return undefined;
		return onBoard(game).find((r) => r.reminderId === held.reminderId);
	});
	// A board token gone from the board (removed, undone, moved by a drag) is let go.
	$effect(() => {
		if (hand.held?.kind === 'placed' && !placed) hand.putDown();
	});
	// Its seats marked as while it is dragged.
	$effect(() => {
		if (hand.held?.kind !== 'placed') return;
		onHints({ seats: [], reminder: placed });
		return () => onHints({ seats: [] });
	});

	/**
	 * A # token's number, picked in the pill (plan M48, Trevor 2026-11-04: any number but 1 took
	 * going into its settings): the bank's # places the one picked, a placed one changes to it.
	 */
	const bankNumber = $derived(hand.held?.kind === 'bank' && !!hand.held.item.number);
	const placedNumber = $derived(
		placed && isNumberSymbol(placed.symbol) ? symbolNumber(placed.symbol) : undefined
	);
	function pickNumber(n: number) {
		if (bankNumber) hand.setNumber(n);
		else if (placed)
			grimoire.run({
				type: 'SetReminderSymbol',
				reminderId: placed.reminderId,
				symbol: numberSymbol(n)
			});
	}

	/**
	 * A counting run stacked in the bank (plan M53, Trevor 2026-11-06: stacked in the bin): the
	 * pill picks which of its tokens goes down, the next one first.
	 */
	const heldRun = $derived(
		hand.held?.kind === 'bank' && (hand.held.item.run?.length ?? 0) > 1 ? hand.held.item : undefined
	);
	function pickRun(label: string) {
		if (heldRun) hand.held = { kind: 'bank', item: { ...heldRun, label: label as ReminderLabel } };
	}

	/**
	 * The bank's plain ∞ or # in hand, given its words and look before it goes on a seat, as on
	 * a player's tray (PlayerReminderBin): only the copy placed next has them.
	 */
	const plain = $derived.by(() => {
		const item = hand.held?.kind === 'bank' ? hand.held.item : undefined;
		return item && isGeneric(item) && !item.token ? item : undefined;
	});
	const plainFace = $derived(
		plain && gestures.face(plain, plain.number ? hand.number : undefined, hand.look)
	);
	let editOpen = $state(false);
	const scriptCharacters = $derived(
		scriptCharacterIds(game.script).flatMap((id) => characters.get(id) ?? [])
	);

	const actions = $derived.by(() => {
		const held = hand.held;
		const putDown = () => hand.putDown();
		if (held?.kind === 'bank')
			return heldTokenActions(grimoire, held.item, {
				edit: (tokenId) => gestures.editToken(tokenId),
				editHeld: () => (editOpen = true),
				duplicate: (tokenId) => gestures.duplicateToken(tokenId),
				remove: (tokenId) => gestures.askDelete(tokenId),
				putDown
			});
		if (!placed || !held) return [];
		const edit = () => hand.showAbout(held);
		return placedTokenActions(grimoire, placed, {
			remove: (id) => gestures.takeOff(id),
			putDown,
			edit
		});
	});

	$effect(() => {
		const el = board;
		const held = hand.held;
		if (!el || !held) return;
		// A bank token's taps on the bank stay the bank's; a board token's drop it there.
		const keep = (target: Element) =>
			!!target.closest('[data-testid="reminder-in-hand"]') ||
			(held.kind === 'bank' && !!target.closest('[data-tray]'));
		return dropOnTap(el, keep, (x, y) => gestures.drop(x, y));
	});
</script>

{#if hand.held}
	{@const held = hand.held}
	<ReminderInHand
		{actions}
		bind:menuOpen={hand.menuOpen}
		onAbout={() => (plain ? (editOpen = true) : hand.showAbout(held))}
		onPutDown={() => hand.putDown()}
	>
		{#snippet token()}
			{#if plainFace}<BoardReminder
					{...placedLook(plainFace, characters)}
				/>{:else if held.kind === 'bank'}<BoardReminder
					{...bankView(held.item, characters)}
					{...reminderPlacing(game, held.item, characters)}
				/>{:else if placed}<BoardReminder
					{...placedLook(placed, characters)}
					{...reminderPlacing(game, placed, characters)}
				/>{/if}
		{/snippet}
		{#snippet extra()}
			<HeldTokenPick
				number={bankNumber ? hand.number : placedNumber}
				onNumber={pickNumber}
				run={heldRun ? { labels: heldRun.run ?? [], label: heldRun.label } : undefined}
				onRun={pickRun}
			/>
		{/snippet}
	</ReminderInHand>
{/if}

<GenericLookDialog
	bind:open={editOpen}
	look={plainFace}
	onChange={(change) => hand.setLook(change)}
	onDelete={() => hand.putDown()}
	deleteLabel={t('common.putDown')}
	tokenKey={plain?.key}
	onCountsUp={(countsUp) => hand.setLook({ countsUp })}
	{scriptCharacters}
/>
