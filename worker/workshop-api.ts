/** How the app Worker reaches the Workshop (worker/workshop.ts) in the shared data Worker. */
import type {
	WorkshopDownload,
	WorkshopItem,
	WorkshopMine,
	WorkshopPage,
	WorkshopPublishRequest,
	WorkshopPublishResult
} from '../src/lib/core/workshop/workshop.ts';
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
import type { AiPart } from '../src/lib/core/workshop/workshop-ai.ts';
import type { ShareChange, ShareResult } from '../src/lib/core/workshop/workshop-share.ts';
import { remote, type DataBinding } from './shared-data.ts';
import type { WrittenIssue } from './workshop-issues.ts';
import type { Named } from './workshop-people.ts';
import type { reviewsBy } from './workshop-reviews.ts';
import type { Reader } from './workshop-share.ts';
import type { SalesHere, WorkshopSales } from './workshop-sales.ts';
import type { TakesRoom } from './workshop-room.ts';

export interface WorkshopEnv {
	DATA?: DataBinding;
}

/** The one Workshop, in the shared data Worker; undefined where that Worker isn't bound. */
export function workshop(env: WorkshopEnv): WorkshopApi | undefined {
	return env.DATA ? remote<WorkshopApi>(env.DATA, 'workshop', 'all') : undefined;
}

/** The part about paid items (workshop-sales.ts). */
type SalesApi = Pick<
	WorkshopSales,
	| 'setPrice'
	| 'startSale'
	| 'addSale'
	| 'sale'
	| 'salesOf'
	| 'keepSale'
	| 'sellerAt'
	| 'addSeller'
	| 'keepSeller'
>;

/** What an account wrote on items, for its own copy of its data (account/export.ts). */
export interface WorkshopWritten {
	reviews: ReturnType<typeof reviewsBy>;
	issues: WrittenIssue[];
}

type Got = WorkshopDownload | 'buy' | undefined;

/** What the app Worker calls; each call goes over the service binding as plain data. */
export interface WorkshopApi extends SalesApi {
	list(here?: SalesHere): Promise<WorkshopItem[]>;
	opens(id: string, reader: Reader): Promise<boolean>;
	page(id: string, reader?: Reader, here?: SalesHere): Promise<WorkshopPage | undefined>;
	/** `buy` when the reader has to buy it first. */
	download(id: string, version?: number, reader?: Reader): Promise<Got>;
	file(id: string, version?: number, reader?: Reader): Promise<Got>;
	publish(
		author: string,
		authorName: string,
		item: WorkshopPublishRequest,
		now: number,
		/** The most bytes its owner's items may hold (storage-room.ts). */
		room: number,
		/** The provider a price it names sells through. */
		provider?: string
	): Promise<WorkshopPublishResult>;
	bytesOf(account: string): Promise<number>;
	whoseRoom(change: TakesRoom): Promise<string | undefined>;
	release(account: string, id: string, version: number, now: number): Promise<boolean>;
	share(account: string, id: string, change: ShareChange): Promise<ShareResult | undefined>;
	stateAi(account: string, id: string, parts: AiPart[], admin?: boolean): Promise<boolean>;
	enterCode(id: string, code: string): Promise<boolean>;
	favourite(account: string, id: string, on: boolean): Promise<number | undefined>;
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
	mine(account: string, name: string | null, here?: SalesHere): Promise<WorkshopMine>;
	written(account: string): Promise<WorkshopWritten>;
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
	answer(account: string, answer: InvitationAnswer): Promise<boolean>;
	forget(account: string): Promise<void>;
}
