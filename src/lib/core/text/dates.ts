/**
 * Every way the app writes a date, by name, with the month in full (Trevor, 2027-01-02: "use full
 * months in other locations as well"). Screens ask for one with `intl.date(at, 'day')`; the
 * server, the service worker and link previews, which have no interface language, read it here.
 */
export const DATE_SHAPES = {
	/** "January 8, 2027" */
	day: { month: 'long', day: 'numeric', year: 'numeric' },
	/** "January 8, 2027 at 7:30 PM" */
	dayTime: {
		month: 'long',
		day: 'numeric',
		year: 'numeric',
		hour: 'numeric',
		minute: '2-digit'
	},
	/** "January 8", where the year is plain. */
	monthDay: { month: 'long', day: 'numeric' },
	/** "January 8 at 7:30 PM" */
	monthDayTime: { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' },
	/** "Fri, January 8" */
	weekday: { weekday: 'short', month: 'long', day: 'numeric' },
	/** "Fri, January 8 at 7:30 PM" */
	weekdayTime: {
		weekday: 'short',
		month: 'long',
		day: 'numeric',
		hour: 'numeric',
		minute: '2-digit'
	},
	/** "January 2027" */
	month: { month: 'long', year: 'numeric' },
	/** "7:30 PM" */
	time: { hour: 'numeric', minute: '2-digit' },

	// Short months, only where a full one has no room: a chart's bars and a chat line's stamp.
	/** "Jan 8" */
	chartDay: { month: 'short', day: 'numeric' },
	/** "Jan" */
	chartMonth: { month: 'short' },
	/** "Jan 2027" */
	chartMonthYear: { month: 'short', year: 'numeric' },
	/** "Jan 8, 7:30 PM" */
	chatDayTime: { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

export type DateShape = keyof typeof DATE_SHAPES;

/** "December 29, 2026 at 12:00 AM UTC", for an email, whose reader's time zone isn't known. */
export const utcText = (at: number): string =>
	new Intl.DateTimeFormat('en-US', {
		...DATE_SHAPES.dayTime,
		timeZone: 'UTC',
		timeZoneName: 'short'
	}).format(at);
