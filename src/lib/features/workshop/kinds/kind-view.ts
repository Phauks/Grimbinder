/**
 * What an item's own page shows beyond what every item has (Download, facts, About, Needs,
 * Versions): each kind's extras, one entry per kind in `kind-pages.ts`. A kind with a button of
 * its own (Use as your laurel) has a view, its state read from the item's file, which the
 * button and its sections share.
 */
import type { Component } from 'svelte';
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

/** A kind's own state on its page, read from the item's file, and its button. */
export interface KindView {
	/** The button's icon, in place of Play. */
	readonly icon: IconSlot;
	/** The button's words. */
	label(): string;
	/** Whether the button can act yet: the file has been read. */
	ready(): boolean;
	/** What the button does, once `ensureAdded` has put the item in the Library. */
	act(ensureAdded: () => Promise<boolean>): Promise<void>;
	/** Reads the item's file for the page; a hidden item may show nothing. */
	load(id: string, hidden: boolean): Promise<void>;
	/** The file as Download keeps it, with anything changed on the page (a background's settings). */
	fileForDownload?(file: unknown): unknown;
	/** Stops anything the page started (a recording playing). */
	close?(): void;
}

/** What a kind's section is given. */
export interface KindSectionProps {
	id: string;
	item: WorkshopItem;
	hidden: boolean;
	view: KindView | undefined;
}

/** A kind's extras on its page. */
export interface KindPage {
	/** Its own state and button (a fresh one for each page). */
	view?: () => KindView;
	/** Shown above About: a preview. */
	above?: Component<KindSectionProps>;
	/** Shown below About: what the item holds. */
	below?: Component<KindSectionProps>;
	/** Shown last, after Versions. */
	end?: Component<KindSectionProps>;
	/** Play opens it: a script plays at once; a mode or rule is added, then New game opens. */
	playable?: true;
}
