/** Days and times where the reader is. Cloudflare says which time zone that is; nothing keeps it. */

export function zoneOf(request: Request): string {
	const zone = request.cf?.timezone;
	if (typeof zone !== 'string') return 'UTC';
	try {
		new Intl.DateTimeFormat('en-US', { timeZone: zone });
		return zone;
	} catch {
		return 'UTC';
	}
}

/** When each of the last `count` days began in `zone`, oldest first, today's last. */
export function dayStarts(now: number, zone: string, count: number): number[] {
	const format = new Intl.DateTimeFormat('en-US', {
		timeZone: zone,
		hourCycle: 'h23',
		year: 'numeric',
		month: 'numeric',
		day: 'numeric',
		hour: 'numeric',
		minute: 'numeric',
		second: 'numeric'
	});
	/** The clock on the wall there, as if it were UTC. */
	const wall = (time: number): number => {
		const part = Object.fromEntries(
			format.formatToParts(time).map(({ type, value }) => [type, Number(value)])
		);
		return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second);
	};
	const today = new Date(wall(now));
	return Array.from({ length: count }, (_, index) => {
		const midnight = Date.UTC(
			today.getUTCFullYear(),
			today.getUTCMonth(),
			today.getUTCDate() - (count - 1 - index)
		);
		const near = midnight - (wall(midnight) - midnight);
		// Again from there, as the clocks may have changed in between.
		return midnight - (wall(near) - near);
	});
}
