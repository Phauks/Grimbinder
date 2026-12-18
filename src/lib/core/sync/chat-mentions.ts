/**
 * @mentions in chat (Trevor, 2026-12-17: "allow @ mentioning people in chat"). A mention is an
 * @ and a person's name in the text itself, so nothing new goes through the room: each phone
 * finds the names of the people in that chat in the words it got.
 */

/** A run of a line's text: plain words, or a mention of one person by speaker id. */
export type TextRun = { text: string } | { text: string; mention: string };

/** A person who can be mentioned: their speaker id and their name as shown. */
export interface Mentionable {
	id: string;
	name: string;
}

/** The longest name first, so "Ann Lee" wins over "Ann". */
function byLength(people: readonly Mentionable[]): Mentionable[] {
	return people.filter((p) => p.name.trim()).toSorted((a, b) => b.name.length - a.name.length);
}

/** Whether `char` may follow a name for it to count as a whole name. */
function ends(char: string | undefined): boolean {
	return char === undefined || !/[\p{L}\p{N}_]/u.test(char);
}

/** `text` split into plain runs and mentions of `people`, in order. */
export function textRuns(text: string, people: readonly Mentionable[]): TextRun[] {
	const sorted = byLength(people);
	const runs: TextRun[] = [];
	let plain = '';
	let i = 0;
	while (i < text.length) {
		const at = text[i] === '@' && (i === 0 || !/[\p{L}\p{N}_]/u.test(text[i - 1]));
		const who = at
			? sorted.find(
					(p) =>
						text.slice(i + 1, i + 1 + p.name.length).toLowerCase() === p.name.toLowerCase() &&
						ends(text[i + 1 + p.name.length])
				)
			: undefined;
		if (!who) {
			plain += text[i];
			i += 1;
			continue;
		}
		if (plain) runs.push({ text: plain });
		plain = '';
		const length = 1 + who.name.length;
		runs.push({ text: text.slice(i, i + length), mention: who.id });
		i += length;
	}
	if (plain) runs.push({ text: plain });
	return runs;
}

/** Whether `text` mentions `id`. */
export function mentions(text: string, people: readonly Mentionable[], id: string): boolean {
	return textRuns(text, people).some((run) => 'mention' in run && run.mention === id);
}

/**
 * The name being typed after an @ at the end of `text` (what the mention list filters by), or
 * `undefined` when the text doesn't end in one.
 */
export function mentionQuery(text: string): string | undefined {
	const match = /(?:^|\s)@([^\s@]{0,30})$/u.exec(text);
	return match ? match[1] : undefined;
}

/** `people` whose names start with `query`, by name. */
export function mentionChoices(
	people: readonly Mentionable[],
	query: string
): readonly Mentionable[] {
	const q = query.toLowerCase();
	return people
		.filter((p) => p.name.trim() && p.name.toLowerCase().startsWith(q))
		.toSorted((a, b) => a.name.localeCompare(b.name));
}

/** `text` with its last @ and what follows replaced by a mention of `name`, and a space. */
export function withMention(text: string, name: string): string {
	const at = text.lastIndexOf('@');
	return `${at < 0 ? text : text.slice(0, at)}@${name} `;
}
