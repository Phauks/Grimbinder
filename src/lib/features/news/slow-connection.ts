interface Connection {
	saveData?: boolean;
	effectiveType?: string;
}

/**
 * Whether the browser says the connection is slow, or was told to save data. Only Chromium says
 * (developer.mozilla.org/docs/Web/API/NetworkInformation); elsewhere a video that keeps stopping
 * is what tells (NewsVideo).
 */
export function slowConnection(): boolean {
	const { connection } = navigator as Navigator & { connection?: Connection };
	return !!connection?.saveData || /^(slow-2g|2g|3g)$/.test(connection?.effectiveType ?? '');
}
