/** A sentence, or a line of its own such as a name, with where its words are on the page. */
export interface Phrase {
	text: string;
	/** The page's words from `start` to `end` of `text`; all of them when left out. */
	range(start?: number, end?: number): Range;
}

interface Piece {
	node: Text;
	/** Where this node's text starts in the line. */
	at: number;
}

/** Up to a full stop, question or exclamation mark that ends a word, or to the line's end. */
const SENTENCE = /\S.*?(?:[.!?]+["'\u2019\u201d)\]]*(?=\s|$)|$)/gs;

const inline = (element: Element) => getComputedStyle(element).display.startsWith('inline');

/** Whether a screen reader would skip it too. */
function unread(element: Element): boolean {
	if (element.matches('[aria-hidden="true"], [inert], script, style')) return true;
	const { display, visibility } = getComputedStyle(element);
	return display === 'none' || visibility === 'hidden';
}

/**
 * The words shown in `root`, in order, a phrase at a time: a block ends a phrase, and so does
 * a sentence, so a voice pauses where a reader would and each can be marked as it is read.
 */
export function readPhrases(root: Element): Phrase[] {
	const phrases: Phrase[] = [];
	let pieces: Piece[] = [];
	let line = '';

	const endLine = () => {
		const held = pieces;
		const text = line;
		pieces = [];
		line = '';
		/** The node that holds place `at` of the line, and the place in it. */
		const place = (at: number, end: boolean): [Text, number] => {
			const piece = held.findLast((p) => (end ? p.at < at : p.at <= at)) ?? held[0]!;
			return [piece.node, Math.min(at - piece.at, piece.node.length)];
		};
		for (const match of text.matchAll(SENTENCE)) {
			const from = match.index;
			const said = match[0].trimEnd();
			phrases.push({
				text: said,
				range(start = 0, end = said.length) {
					const range = document.createRange();
					range.setStart(...place(from + start, false));
					range.setEnd(...place(from + end, true));
					return range;
				}
			});
		}
	};

	const walk = (node: Node) => {
		if (node instanceof Text) {
			if (!node.data) return;
			pieces.push({ node, at: line.length });
			line += node.data;
			return;
		}
		if (!(node instanceof Element) || unread(node)) return;
		const block = node.tagName === 'BR' || !inline(node);
		if (block) endLine();
		node.childNodes.forEach(walk);
		if (block) endLine();
	};
	walk(root);
	endLine();
	return phrases;
}
