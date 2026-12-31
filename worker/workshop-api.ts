/** How the app Worker reaches the Workshop (worker/workshop.ts) in the shared data Worker. */
import type { BlockedWork } from '../src/lib/core/workshop/workshop-blocked.ts';
import type {
	WorkshopDownload,
	WorkshopItem,
	WorkshopKind,
	WorkshopMine,
	WorkshopPage,
	WorkshopPublishRequest,
	WorkshopPublishResult
} from '../src/lib/core/workshop/workshop.ts';
import type { WorkshopGameNames } from '../src/lib/core/workshop/workshop-game-names.ts';
import type { WorkshopCloseUp } from '../src/lib/core/workshop/close-up-kinds.ts';
import type { WorkshopOutside } from '../src/lib/core/workshop/workshop-outside.ts';
import type {
	WorkshopReviewRequest,
	WorkshopReviews
} from '../src/lib/core/workshop/workshop-reviews.ts';
import type {
	WorkshopIssueRequest,
	WorkshopIssueThread
} from '../src/lib/core/workshop/workshop-issues.ts';
import type {
	InvitationAnswer,
	PeopleChange,
	PeopleResult,
	WorkshopPerson
} from '../src/lib/core/workshop/workshop-people.ts';
import type { WorkshopNumbers } from '../src/lib/core/workshop/workshop-numbers.ts';
import type { AiPart } from '../src/lib/core/workshop/workshop-ai.ts';
import type { ShareChange, ShareResult } from '../src/lib/core/workshop/workshop-share.ts';
import { remote, type DataBinding } from './shared-data.ts';
import type { CreditOnAccount, FoundAccount } from './workshop-credited.ts';
import type { NamedItem } from './workshop-written.ts';
import type { WrittenIssue } from './workshop-issues.ts';
import type { CreditAnswer, CreditedAccount } from '../src/lib/core/workshop/credited-accounts.ts';
import type { Named } from './workshop-people.ts';
import type { reviewsBy } from './workshop-reviews.ts';
import type {
	AchievementStats,
	Counted,
	CountedSets,
	CountRequest
} from '../src/lib/core/workshop/workshop-achievements.ts';
import type { Reader } from './workshop-share.ts';
import type { ServedPicture } from './workshop-files.ts';
import type { TakesRoom } from './workshop-room.ts';

export interface WorkshopEnv {
	DATA?: DataBinding;
}

/** The one Workshop, in the shared data Worker; undefined where that Worker isn't bound. */
export function workshop(env: WorkshopEnv): WorkshopApi | undefined {
	return env.DATA ? remote<WorkshopApi>(env.DATA, 'workshop', 'all') : undefined;
}

/** What an account wrote on items, for its own copy of its data (account/export.ts). */
export interface WorkshopWritten {
	reviews: ReturnType<typeof reviewsBy>;
	issues: WrittenIssue[];
	/** The Workshop credits tied to it, accepted or waiting. */
	credits: CreditOnAccount[];
	/** The creators it follows, by username. */
	following: string[];
	/** What it is counted with, and since when (worker/workshop-achievements.ts). */
	countedAchievements: Counted & { sets: CountedSets };
}

/** An item someone works on: its author, their team, or a collaborator who accepted. */
export interface WorksOn {
	kind: WorkshopKind;
	/** Its newest version, a beta that waits for its release or not. */
	newest: number;
	/** Whether anyone else works on it too. */
	others: boolean;
	/** Whether they may take it down. */
	manages: boolean;
	/** It is theirs: they run the call of its people. */
	author: boolean;
}

/** The items whose drafts an account's closing or deletion touches (workshop-closed.ts). */
export interface ItemsWithDrafts {
	own: string[];
	others: string[];
}

/** What the app Worker calls; each call goes over the service binding as plain data. */
export interface WorkshopApi {
	list(): Promise<WorkshopItem[]>;
	/** Each listed game's character names; missing from an older data Worker. */
	gameNames(): Promise<WorkshopGameNames[]>;
	/** Other makers' games and script sites; missing from an older data Worker. */
	outside(): Promise<WorkshopOutside>;
	opens(id: string, reader: Reader): Promise<boolean>;
	/** What `account` works on it as; undefined for anyone else. Missing from an older data Worker. */
	worksOn(account: string, id: string): Promise<WorksOn | undefined>;
	page(id: string, reader?: Reader): Promise<WorkshopPage | undefined>;
	download(
		id: string,
		version?: number,
		reader?: Reader,
		held?: boolean
	): Promise<WorkshopDownload | undefined>;
	/** One item's numbers, for who works on it and admins. */
	itemNumbers(id: string, account: string, admin: boolean): Promise<WorkshopNumbers | undefined>;
	/** The numbers of every item the account published or works on. */
	numbers(account: string): Promise<WorkshopNumbers>;
	file(id: string, version?: number, reader?: Reader): Promise<WorkshopDownload | undefined>;
	/** What its picture shows of it in use; missing from an older data Worker. */
	closeUp(id: string, version?: number, reader?: Reader): Promise<WorkshopCloseUp | undefined>;
	/** One of its pictures; `admin` opens a hidden item's. */
	picture(id: string, hash: string, reader?: Reader): Promise<ServedPicture | undefined>;
	publish(
		author: string,
		authorName: string,
		item: WorkshopPublishRequest,
		now: number,
		/** The most bytes its owner's items may hold (storage-room.ts). */
		room: number,
		/** The accounts new to its credits. */
		found?: readonly FoundAccount[]
	): Promise<WorkshopPublishResult>;
	credited(id: string, account: string): Promise<CreditedAccount[]>;
	bytesOf(account: string): Promise<number>;
	/** What every account's items hold, those that hold anything. */
	bytesByAuthor(): Promise<[author: string, bytes: number][]>;
	whoseRoom(change: TakesRoom): Promise<string | undefined>;
	release(account: string, id: string, version: number, now: number): Promise<boolean>;
	uncredit(id: string, name: string): Promise<boolean>;
	share(account: string, id: string, change: ShareChange): Promise<ShareResult | undefined>;
	stateAi(account: string, id: string, parts: AiPart[], admin?: boolean): Promise<boolean>;
	enterCode(id: string, code: string): Promise<boolean>;
	favourite(account: string, id: string, on: boolean): Promise<number | undefined>;
	/** How many people have each achievement of these sets, and whether `account` is counted. */
	achievementStats(
		items: string[],
		account: string | undefined,
		now: number
	): Promise<AchievementStats>;
	countAchievements(account: string, change: CountRequest, now: number): Promise<Counted>;
	review(
		account: string,
		authorName: string,
		id: string,
		review: WorkshopReviewRequest,
		now: number
	): Promise<WorkshopReviews | 'gone' | 'yours'>;
	removeReview(
		account: string,
		id: string,
		review: string,
		admin?: boolean
	): Promise<WorkshopReviews | undefined>;
	issue(id: string, n: number, account?: string): Promise<WorkshopIssueThread | undefined>;
	openIssue(
		account: string,
		authorName: string,
		id: string,
		issue: WorkshopIssueRequest,
		now: number
	): Promise<number | undefined>;
	reply(
		account: string,
		authorName: string,
		id: string,
		n: number,
		text: string,
		now: number
	): Promise<boolean>;
	setIssueOpen(
		account: string,
		id: string,
		n: number,
		open: boolean,
		admin?: boolean
	): Promise<boolean>;
	removeFromIssue(
		account: string,
		id: string,
		n: number,
		reply?: string,
		admin?: boolean
	): Promise<boolean>;
	remove(author: string, id: string, admin?: boolean): Promise<boolean>;
	hide(id: string, hidden: boolean): Promise<boolean>;
	pick(id: string, picked: boolean): Promise<boolean>;
	/** These items' names and owners, hidden ones too, for the admin log; without those gone. */
	named(ids: string[]): Promise<NamedItem[]>;
	mine(account: string, name: string | null): Promise<WorkshopMine>;
	/** The account has this username now. */
	renamed(account: string, name: string): Promise<void>;
	written(account: string): Promise<WorkshopWritten>;
	/** Whether `account` follows the creator (worker/workshop-follows.ts). */
	follows(account: string, creator: string): Promise<boolean>;
	/** Follows a creator or stops; false when the account follows as many as it may. */
	follow(account: string, creator: Named, on: boolean): Promise<boolean>;
	/** What these accounts published and reviewed, for one that blocks them (workshop-written.ts). */
	madeBy(accounts: string[]): Promise<BlockedWork>;
	/** New items by the creators the account follows, newest first. */
	newFromFollowed(account: string, now: number): Promise<WorkshopItem[]>;
	/** `invitee` is who an invitation names, looked up; undefined when there is nobody to ask. */
	changePeople(
		by: Named,
		id: string,
		change: PeopleChange,
		invitee: Named | undefined,
		now: number,
		/** For handing an item over: the most bytes its new owner's items may hold. */
		room?: number
	): Promise<PeopleResult | 'gone'>;
	team(account: string): Promise<WorkshopPerson[]>;
	changeTeam(
		by: Named,
		change: PeopleChange,
		invitee: Named | undefined,
		now: number
	): Promise<PeopleResult>;
	answer(account: string, answer: InvitationAnswer | CreditAnswer): Promise<boolean>;
	/** Missing from an older data Worker. */
	itemsWithDrafts(account: string): Promise<ItemsWithDrafts>;
	/** Takes what a closed account did here away, or brings it back (workshop-closed.ts). */
	show(account: string, on: boolean): Promise<void>;
	forget(account: string): Promise<void>;
}
