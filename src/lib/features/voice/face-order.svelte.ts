/**
 * The order this device keeps the call's faces in: the ones it pinned first, then the ones it
 * dragged. VoiceCall extends it; the room never hears any of it.
 */
import { moveOnto } from '#lib/ui/drag-reorder.ts';
import { CallChat } from './chat/call-chat.svelte.ts';

export abstract class FaceOrder extends CallChat {
	/**
	 * Faces this device keeps first, in the order pinned (Trevor, 2026-12-17: "allow pinning
	 * multiples"; "enlarging is not pinning"). This device's own choice: the room never hears it.
	 */
	pinned = $state<string[]>([]);

	/**
	 * The order this device dragged the other faces into (Trevor, 2026-12-17: "allow dragging to
	 * rearrange players"), by speaker id; faces it never placed follow in the room's order.
	 */
	order = $state<string[]>([]);

	/** Pins `speaker`'s face first, after any pinned before, or unpins it. */
	pin(speaker: string, on: boolean): void {
		const others = this.pinned.filter((id) => id !== speaker);
		this.pinned = on ? [...others, speaker] : others;
	}

	/**
	 * Moves `speaker`'s face to where `onto`'s is, among the faces `shown` now: among the pinned
	 * when both are pinned, else among the rest.
	 */
	arrange(speaker: string, onto: string, shown: readonly string[]): void {
		if (this.pinned.includes(speaker) && this.pinned.includes(onto)) {
			this.pinned = moveOnto(this.pinned, speaker, onto);
		} else {
			this.order = moveOnto(
				shown.filter((id) => !this.pinned.includes(id)),
				speaker,
				onto
			);
		}
	}
}
