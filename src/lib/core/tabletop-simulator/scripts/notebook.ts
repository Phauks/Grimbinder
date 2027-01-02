/**
 * The notebook a table comes with, which some scripts keep their settings in. They read and write
 * their own copy of it: people read the rules on the table's page, not here.
 */
import { isObject, text, type Json } from '../save-json.ts';
import type { Command } from './thing-commands.ts';
import { num, table, words } from './values.ts';

interface Tab {
	title: string;
	body: string;
	color: string;
}

export class Notebook {
	notes: string;
	/** By the number each tab has for as long as it is there. */
	readonly tabs: Map<number, Tab>;
	constructor({ Note, TabStates }: Json) {
		this.notes = text(Note);
		const tabs = isObject(TabStates) ? Object.values(TabStates).filter(isObject) : [];
		this.tabs = new Map(
			tabs.map(({ title, body, color }, index) => [
				index,
				{
					title: text(title),
					body: typeof body === 'string' ? body : '',
					color: text(color) || 'Grey'
				}
			])
		);
	}
}

export const NOTES: Record<string, Command> = {
	getNotes: ({ notebook }) => notebook.notes,
	setNotes: ({ notebook }, [notes]) => {
		notebook.notes = words(notes);
		return true;
	},
	getNotebookTabs: ({ notebook }) =>
		[...notebook.tabs].map(([index, { title, body, color }]) => ({ index, title, body, color })),
	addNotebookTab: ({ notebook }, [given]) => {
		const { title, body, color } = table(given);
		const index = Math.max(-1, ...notebook.tabs.keys()) + 1;
		notebook.tabs.set(index, {
			title: words(title),
			body: words(body),
			color: words(color) || 'Grey'
		});
		return index;
	},
	editNotebookTab: ({ notebook }, [given]) => {
		const { index, title, body, color } = table(given);
		const tab = notebook.tabs.get(num(index, -1));
		if (!tab) return false;
		if (title !== undefined) tab.title = words(title);
		if (body !== undefined) tab.body = words(body);
		if (color !== undefined) tab.color = words(color);
		return true;
	},
	removeNotebookTab: ({ notebook }, [index]) => notebook.tabs.delete(num(index, -1))
};
