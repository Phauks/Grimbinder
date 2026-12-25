/**
 * Runs `putBack` once the page has answered a press on a switch or a choice: at once when its
 * handler answered there and then, or when the promise it returned settles (a save to a server,
 * a sign-in asked for), so the control doesn't jump back while the answer is on its way.
 */
export function afterAnswer(answer: unknown, putBack: () => void): void {
	if (answer instanceof Promise) void answer.finally(putBack);
	else queueMicrotask(putBack);
}
