/** Builds the page from text and elements alone, so nothing sent to it is ever read as HTML. */
type Child = Node | string | undefined | false;

export function element<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	attributes: Record<string, string | undefined>,
	...children: Child[]
): HTMLElementTagNameMap[K] {
	const made = document.createElement(tag);
	for (const [name, value] of Object.entries(attributes))
		if (value !== undefined) made.setAttribute(name, value);
	made.append(...children.filter((child): child is Node | string => !!child));
	return made;
}

/** A link that leaves Twitch, and says so. */
export const linkOut = (address: string, text: string): HTMLAnchorElement =>
	element('a', { href: address, target: '_blank', rel: 'noopener noreferrer' }, `${text} ↗`);
