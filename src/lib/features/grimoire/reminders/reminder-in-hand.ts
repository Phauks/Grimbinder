/**
 * The reminder bank's token in hand (Trevor, 2026-10-30): tapped, it waits for the board to
 * be tapped where it goes (ReminderBank), with its ⋯ in its pill (ReminderInHand).
 */
import type { ReminderId, ReminderInstance } from '#lib/core/model/index.ts';
import type { BankItem } from '#lib/features/board/bank-items.ts';
import { duplicateReminder } from './duplicate-reminder.ts';
import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
import { isGeneric } from '#lib/features/board/reminders.ts';

interface Row {
	value: string;
	label: string;
	onSelect: () => void;
}

/**
 * A held bank token's ⋯ rows: only what this kind of token can do. Each puts the token down,
 * since it changes what the bank holds. Its About is a tap on the token in the pill (Trevor,
 * 2026-10-30), not a row.
 */
export function heldTokenActions(
	grimoire: Grimoire,
	item: BankItem,
	on: {
		edit: (tokenId: string) => void;
		/** The plain ∞ or #: its words and look before it goes on a seat, still in hand. */
		editHeld: () => void;
		duplicate: (tokenId: string) => void;
		remove: (tokenId: string) => void;
		putDown: () => void;
	}
): Row[] {
	const done = (action: () => void) => () => {
		on.putDown();
		action();
	};
	const rows: Row[] = [];
	if (!isGeneric(item)) {
		rows.push({
			value: 'duplicate',
			label: 'Duplicate reminder',
			onSelect: done(() => duplicateReminder(grimoire, item))
		});
		// A Duplicate copy goes back out of the bank, as one on the board does (2026-10-24).
		if (item.extra && grimoire.bankCopyCount(item) > 0)
			rows.push({
				value: 'remove',
				label: 'Remove copy',
				onSelect: done(() => grimoire.removeBankCopy(item))
			});
	}
	const tokenId = item.token?.tokenId;
	if (isGeneric(item) && !tokenId)
		rows.push({ value: 'edit', label: 'Edit token', onSelect: on.editHeld });
	// Its own ✎ in the pill (Trevor, 2026-11-10, option B), Duplicate and Delete under ⋯
	// (Trevor, 2026-11-10): Delete asks first.
	if (tokenId)
		rows.push(
			{ value: 'edit', label: 'Edit token', onSelect: done(() => on.edit(tokenId)) },
			{
				value: 'duplicate',
				label: 'Duplicate token',
				onSelect: () => on.duplicate(tokenId)
			},
			{ value: 'delete', label: 'Delete token', onSelect: done(() => on.remove(tokenId)) }
		);
	return rows;
}

/**
 * A held token from the board's ⋯ rows: Duplicate and Remove, and for an ∞ or # token first
 * Edit token, its own dialog with its number, symbol and text (Trevor, 2026-11-03: they
 * could not find where to give it custom information; tapping the token in the pill also
 * opens it). Moving it is a tap on a seat, and back to the bank a tap on the bank (Trevor,
 * 2026-10-30: no Move or Return rows).
 */
export function placedTokenActions(
	grimoire: Grimoire,
	reminder: Pick<ReminderInstance, 'reminderId' | 'characterId' | 'label'>,
	on: { remove: (reminderId: ReminderId) => void; putDown: () => void; edit: () => void }
): Row[] {
	const edit: Row[] = isGeneric(reminder)
		? [
				{
					value: 'edit',
					label: 'Edit token',
					onSelect: () => {
						on.putDown();
						on.edit();
					}
				}
			]
		: [];
	// A placed ∞ token is duplicated too: copied as it looks, never unusual.
	return [
		...edit,
		{
			value: 'duplicate',
			label: 'Duplicate reminder',
			onSelect: () => {
				on.putDown();
				duplicateReminder(grimoire, reminder);
			}
		},
		{
			value: 'remove',
			label: 'Remove reminder',
			onSelect: () => {
				on.putDown();
				on.remove(reminder.reminderId);
			}
		}
	];
}

/** How far a press may move and still be a tap, in px. */
const SLOP = 10;

/**
 * Takes the board's taps while a token is held: a tap anywhere on `board` but on what `keep`
 * keeps (the pill, and for a bank token the bank) calls `onTap` at that client point instead of reaching what is
 * under it. A swipe does nothing. Returns the cleanup.
 */
export function dropOnTap(
	board: HTMLElement,
	keep: (target: Element) => boolean,
	onTap: (x: number, y: number) => void
): () => void {
	let down: { x: number; y: number; id: number } | undefined;
	const ours = (event: Event) => event.target instanceof Element && keep(event.target);
	const pointerdown = (event: PointerEvent) => {
		if (ours(event) || !event.isPrimary) return;
		event.stopPropagation();
		down = { x: event.clientX, y: event.clientY, id: event.pointerId };
	};
	const pointerup = (event: PointerEvent) => {
		if (!down || event.pointerId !== down.id) return;
		event.stopPropagation();
		const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
		down = undefined;
		if (moved >= SLOP) return;
		swallowNextClick();
		onTap(event.clientX, event.clientY);
	};
	board.addEventListener('pointerdown', pointerdown, true);
	board.addEventListener('pointerup', pointerup, true);
	return () => {
		board.removeEventListener('pointerdown', pointerdown, true);
		board.removeEventListener('pointerup', pointerup, true);
	};
}

/**
 * The click that follows a tap would open what is under the finger, and a placing can open a
 * question right there (the Shabaloth's "Alive" asks "Revive?"): its click landed on the
 * question's Cancel and closed it at once on phones (M21, Trevor 2026-11-02). So the next
 * click is swallowed wherever it lands, unless another press starts first.
 */
function swallowNextClick(): void {
	const swallow = (event: MouseEvent) => {
		event.stopPropagation();
		event.preventDefault();
		done();
	};
	const done = () => {
		window.removeEventListener('click', swallow, true);
		window.removeEventListener('pointerdown', done, true);
		clearTimeout(timer);
	};
	// A click comes straight after its pointerup; one that never comes stops waiting.
	const timer = setTimeout(done, 1000);
	window.addEventListener('click', swallow, true);
	window.addEventListener('pointerdown', done, true);
}
