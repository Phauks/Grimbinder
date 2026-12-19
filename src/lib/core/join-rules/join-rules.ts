/**
 * Rules people accept before they join (Trevor, 2026-12-18: "Allow communities to set rules and
 * guidelines that users have to accept before they join a community", and "Also allow rules to
 * be set for lobbies and public rooms"; option A picked 2026-12-19, a Rules sheet at the moment
 * of joining). A group's owner, or a public game's host, writes them, from scratch or from a
 * template; asking to join a group, or joining a listed room as a newcomer, carries the time of
 * the rules that were accepted, and the server turns the ask away when they have changed since.
 *
 * The templates' words are in the messages (`join-rules.template.*`), each with the credit its
 * source asks for (`join-rules.credit.*`): kept under the rules for as long as they come from it.
 */

/** Long enough for a full anti-harassment policy, short enough to read on a phone. */
export const MAX_JOIN_RULES = 4000;

/**
 * Templates to start from (sources and licences: /mnt/project-files/group-rules/
 * templates-and-licences.md). `short` and `harassment` are the Geek Feminism Community
 * Anti-Harassment Policy (CC0), `table` the Board&Dice Code of Conduct (CC BY 4.0, so its credit
 * stays), `fair-play` our own words.
 */
export const JOIN_RULES_TEMPLATES = ['short', 'table', 'fair-play', 'harassment'] as const;
export type JoinRulesTemplate = (typeof JOIN_RULES_TEMPLATES)[number];

/** Templates whose source asks for credit; the others are credited anyway, except our own. */
export const CREDITED_TEMPLATES: readonly JoinRulesTemplate[] = ['short', 'table', 'harassment'];

/** The rules as written: what the owner or host sends. */
export interface JoinRulesText {
	text: string;
	/** The template they started from; its credit shows under them. */
	template?: JoinRulesTemplate;
}

/** The rules as kept: with when they last changed, which is what a joiner accepts. */
export interface JoinRules extends JoinRulesText {
	at: number;
}

/** Rules as sent, checked: trimmed, line ends made `\n`; undefined when empty or too long. */
export function parseJoinRulesText(value: unknown): JoinRulesText | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const v = value as Record<string, unknown>;
	if (typeof v.text !== 'string') return undefined;
	const text = v.text.replace(/\r\n?/g, '\n').trim();
	if (!text || text.length > MAX_JOIN_RULES) return undefined;
	const template = JOIN_RULES_TEMPLATES.find((id) => id === v.template);
	return template ? { text, template } : { text };
}

/** Kept rules read back; undefined for anything else. */
export function parseJoinRules(value: unknown): JoinRules | undefined {
	const text = parseJoinRulesText(value);
	const at = (value as { at?: unknown } | null)?.at;
	if (!text || typeof at !== 'number' || !Number.isFinite(at) || at <= 0) return undefined;
	return { ...text, at };
}

/**
 * The rules to keep after a change: the same words and template keep their time, so nobody has
 * to accept them again; anything new is stamped `now`.
 */
export function stampJoinRules(
	previous: JoinRules | undefined,
	next: JoinRulesText | undefined,
	now: number
): JoinRules | undefined {
	if (!next) return undefined;
	if (previous && previous.text === next.text && previous.template === next.template) {
		return previous;
	}
	return { ...next, at: now };
}

/** Whether a joiner accepted these rules (by their time); true when there are none. */
export function acceptsJoinRules(rules: JoinRules | undefined, accepted: unknown): boolean {
	return !rules || accepted === rules.at;
}

/** A paragraph, or a list: lines starting "- " or "* " read as a list, as notes do. */
export type JoinRulesBlock = { kind: 'text'; text: string } | { kind: 'list'; items: string[] };

/** The rules as people read them: each line a paragraph, list lines gathered into lists. */
export function joinRulesBlocks(text: string): JoinRulesBlock[] {
	const blocks: JoinRulesBlock[] = [];
	for (const raw of text.split('\n')) {
		const line = raw.trim();
		if (!line) continue;
		const item = /^[-*]\s+(.*)$/.exec(line)?.[1];
		const last = blocks.at(-1);
		if (item === undefined) blocks.push({ kind: 'text', text: line });
		else if (last?.kind === 'list') last.items.push(item);
		else blocks.push({ kind: 'list', items: [item] });
	}
	return blocks;
}
