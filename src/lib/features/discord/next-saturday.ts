/** 8 in the evening on the Saturday after `now`, for an example game. */
export function nextSaturday(now: number): number {
	const day = new Date(now);
	day.setDate(day.getDate() + (6 - day.getDay() || 7));
	return day.setHours(20, 0, 0, 0);
}
