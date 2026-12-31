/** What a row of page numbers shows: numbers, and a gap where some are left out. */
export type PagePlace = number | 'gap';

/** So many places in the row, always, so no number moves as someone turns the pages. */
const PLACES = 7;

/** The first and last page and those around this one, with a gap for the rest. */
export function pagePlaces(page: number, pages: number): PagePlace[] {
	const run = (from: number, length: number) => Array.from({ length }, (_, i) => from + i);
	if (pages <= PLACES) return run(1, pages);
	const ends = PLACES - 2;
	if (page < ends) return [...run(1, ends), 'gap', pages];
	if (page > pages - ends + 1) return [1, 'gap', ...run(pages - ends + 1, ends)];
	return [1, 'gap', page - 1, page, page + 1, 'gap', pages];
}
