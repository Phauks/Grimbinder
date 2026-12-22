/**
 * Issues on a Workshop item (round 2, approved by Trevor 2026-12-18): what is wrong with it, for
 * its author to answer and close. Anyone may read them; opening one or replying takes an account
 * with a username. A problem with the app itself goes to Report a problem instead.
 */
import { isObject } from '../data/validate.ts';
import { plainText } from './plain-text.ts';
import { itemPath } from './workshop.ts';

export const MAX_ISSUE_TITLE = 100;
export const MAX_ISSUE_TEXT = 2000;
/** How many open and how many closed issues an item's page brings, newest first. */
export const ISSUES_SHOWN = 100;
/** The most replies one issue takes. */
export const MAX_REPLIES = 200;

/** One issue, as the item's page lists it. */
export interface WorkshopIssue {
	/** Its number on this item, from 1. */
	n: number;
	/** The username it was opened under. */
	author: string;
	title: string;
	/** The item's version it is about. */
	version: number;
	at: number;
	open: boolean;
	/** The item's version when it was closed, if a later one than it is about: where it is fixed. */
	fixedIn?: number;
	replies: number;
}

export interface WorkshopReply {
	id: string;
	author: string;
	/** Written by someone who works on the item: its author, their team or a collaborator. */
	byAuthor: boolean;
	text: string;
	at: number;
	/** The signed-in account wrote it. */
	mine: boolean;
}

/** `GET /api/workshop/items/<id>/issues/<n>`: an issue opened. */
export interface WorkshopIssueThread {
	issue: WorkshopIssue;
	text: string;
	/** Oldest first. */
	replies: WorkshopReply[];
	/** The signed-in account opened it. */
	mine: boolean;
}

export interface WorkshopIssues {
	/** How many are open. */
	open: number;
	/** The open ones, then the closed, each newest first. */
	list: WorkshopIssue[];
}

/** `POST /api/workshop/items/<id>/issues`: opens one. */
export interface WorkshopIssueRequest {
	title: string;
	text: string;
	version: number;
}

/** What a path below an item's issues does: opens one (no number), reads it, or changes it. */
export type IssueAction = 'reply' | 'state' | 'remove';

export interface IssueTarget {
	id: string;
	n?: number;
	action?: IssueAction;
}

export function issuePath(id: string, n?: number, action?: IssueAction): string {
	return `${itemPath(id)}/issues${n === undefined ? '' : `/${n}`}${action ? `/${action}` : ''}`;
}

/** The item, issue and action a path names, for the Worker; undefined for any other path. */
export function parseIssuePath(path: string): IssueTarget | undefined {
	const match =
		/^\/api\/workshop\/items\/([a-z0-9]{10})\/issues(?:\/([1-9]\d{0,5})(?:\/(reply|state|remove))?)?$/.exec(
			path
		);
	if (!match) return undefined;
	return {
		id: match[1],
		...(match[2] ? { n: Number(match[2]) } : {}),
		...(match[3] ? { action: match[3] as IssueAction } : {})
	};
}

/** An issue as sent, or undefined when it can't be one. */
export function readIssue(body: unknown): WorkshopIssueRequest | undefined {
	if (!isObject(body)) return undefined;
	const title = plainText(body.title, MAX_ISSUE_TITLE);
	const text = plainText(body.text, MAX_ISSUE_TEXT);
	const version = body.version;
	if (!title || !text) return undefined;
	if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return undefined;
	return { title, text, version };
}

/** A reply's words, or undefined when there are none or too many. */
export function readReply(body: unknown): string | undefined {
	return (isObject(body) && plainText(body.text, MAX_ISSUE_TEXT)) || undefined;
}

/** An item's issues with one opened, answered, closed or (`undefined`) deleted. */
export function withIssue(
	issues: WorkshopIssues,
	n: number,
	issue: WorkshopIssue | undefined
): WorkshopIssues {
	const was = issues.list.find((i) => i.n === n);
	const others = issues.list.filter((i) => i.n !== n);
	const list = (issue ? [...others, issue] : others).sort(
		(a, b) => Number(b.open) - Number(a.open) || b.at - a.at || b.n - a.n
	);
	return { open: issues.open + Number(issue?.open ?? false) - Number(was?.open ?? false), list };
}
