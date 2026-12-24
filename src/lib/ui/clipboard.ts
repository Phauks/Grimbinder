/**
 * Copies text to the clipboard, with the toasts each place wants (component review,
 * 2026-10-18: five copies of the same try/catch). Resolves true when it was copied.
 */
import { toast } from '#lib/ui/primitives/toaster.ts';

type Message = readonly [title: string, detail?: string];

/** The window being used, the only one a browser lets copy: a game's pane can be in its own. */
let front: Window | undefined;

/** Copies from `own` while it is the window in use. Returns what stops that. */
export function copyFrom(own: Window): () => void {
	front = own;
	return () => {
		if (front === own) front = undefined;
	};
}

function inFront(): Window {
	return front && !front.closed && front.document.hasFocus() ? front : window;
}

export async function copyText(
	text: string,
	messages: { copied?: Message; failed?: Message } = {}
): Promise<boolean> {
	try {
		await inFront().navigator.clipboard.writeText(text);
		if (messages.copied) toast(...messages.copied);
		return true;
	} catch {
		if (messages.failed) toast(...messages.failed);
		return false;
	}
}
