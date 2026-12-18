/** Time left as minutes and seconds, rounded up, e.g. 7:05. */
export function formatClock(ms: number): string {
	const seconds = Math.ceil(ms / 1000);
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
