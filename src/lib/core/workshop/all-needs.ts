/** What has to download with a Workshop item. */

/**
 * Every item `id` needs, and everything those need, once each and never `id` itself, in the
 * order they should download (what is needed comes before what needs it). `needsOf` gives an
 * item's own needs, or undefined when it is no longer published; those are left out.
 */
export function allNeeds(id: string, needsOf: (id: string) => string[] | undefined): string[] {
	const order: string[] = [];
	const seen = new Set<string>([id]);
	const visit = (from: string) => {
		for (const need of needsOf(from) ?? []) {
			if (seen.has(need)) continue;
			seen.add(need);
			if (needsOf(need) === undefined) continue;
			visit(need);
			order.push(need);
		}
	};
	visit(id);
	return order;
}
