/** What a survey asks (survey.ts), what someone answered, and which question comes next. */
import { isObject } from '#lib/core/data/validate.ts';
import { plainText } from '#lib/core/workshop/plain-text.ts';

export const QUESTION_KINDS = ['stars', 'yes-no', 'one', 'any', 'words'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export interface Question {
	id: string;
	kind: QuestionKind;
	ask: string;
	/** Under the first and the last star. */
	low: string;
	high: string;
	/** What there is to choose from, for `one` and `any`. */
	choices: string[];
	/** Asked only after a low answer to the first question: fewer than five stars, or No. */
	lowOnly: boolean;
	/** People can go on without answering. */
	skip: boolean;
}

/** Stars 1 to 5, yes or no, the number of a choice, the numbers of some, or words. */
export type Answer = number | boolean | number[] | string;
/** By question id; one that was skipped isn't there. */
export type Answers = Readonly<Record<string, Answer>>;

export const STARS = 5;
export const MAX_QUESTIONS = 6;
export const MAX_ASK = 80;
export const MAX_END = 16;
export const MIN_CHOICES = 2;
export const MAX_CHOICES = 8;
export const MAX_CHOICE = 40;
export const MAX_WORDS = 500;

const QUESTION_ID = /^[a-z0-9]{1,12}$/;
export const hasChoices = (kind: QuestionKind): boolean => kind === 'one' || kind === 'any';
/** Kinds with an answer that counts as low. */
export const canBeLow = (kind: QuestionKind): boolean => kind === 'stars' || kind === 'yes-no';

function readQuestion(raw: unknown, first: Question | undefined): Question | undefined {
	if (!isObject(raw) || typeof raw.id !== 'string' || !QUESTION_ID.test(raw.id)) return undefined;
	const kind = QUESTION_KINDS.find((each) => each === raw.kind);
	const ask = plainText(raw.ask, MAX_ASK);
	if (!kind || !ask) return undefined;
	const choices: string[] = [];
	if (hasChoices(kind)) {
		if (!Array.isArray(raw.choices) || raw.choices.length > MAX_CHOICES) return undefined;
		for (const each of raw.choices as unknown[]) {
			const choice = plainText(each, MAX_CHOICE);
			if (!choice || choices.includes(choice)) return undefined;
			choices.push(choice);
		}
		if (choices.length < MIN_CHOICES) return undefined;
	}
	const lowOnly = raw.lowOnly === true;
	if (lowOnly && !(first && canBeLow(first.kind))) return undefined;
	const end = (each: unknown) => (kind === 'stars' ? (plainText(each, MAX_END) ?? '') : '');
	return {
		id: raw.id,
		kind,
		ask,
		low: end(raw.low),
		high: end(raw.high),
		choices,
		lowOnly,
		// Closing the card skips the first.
		skip: first !== undefined && raw.skip === true
	};
}

/** Undefined unless there is at least one and every one is sound. */
export function readQuestions(raw: unknown): Question[] | undefined {
	if (!Array.isArray(raw) || !raw.length || raw.length > MAX_QUESTIONS) return undefined;
	const questions: Question[] = [];
	for (const each of raw as unknown[]) {
		const question = readQuestion(each, questions[0]);
		if (!question || questions.some(({ id }) => id === question.id)) return undefined;
		questions.push(question);
	}
	return questions;
}

const choiceOf = (question: Question, raw: unknown): raw is number =>
	typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw < question.choices.length;

/** What was answered to `question`; undefined when it isn't an answer to it. */
export function readAnswer(question: Question, raw: unknown): Answer | undefined {
	switch (question.kind) {
		case 'stars':
			return typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= STARS
				? raw
				: undefined;
		case 'yes-no':
			return typeof raw === 'boolean' ? raw : undefined;
		case 'one':
			return choiceOf(question, raw) ? raw : undefined;
		case 'any': {
			if (!Array.isArray(raw) || !raw.length) return undefined;
			const picked = [...new Set(raw as unknown[])];
			return picked.every((each) => choiceOf(question, each))
				? (picked as number[]).sort((a, b) => a - b)
				: undefined;
		}
		case 'words':
			return plainText(raw, MAX_WORDS) || undefined;
	}
}

const isLow = (answer: Answer | undefined): boolean =>
	answer === false || (typeof answer === 'number' && answer < STARS);

/** The questions someone who answered this to the first one is asked; all it could be before that. */
export function askedOf(questions: readonly Question[], answers: Answers): Question[] {
	const [first] = questions;
	const answered = answers[first.id];
	return questions.filter(({ lowOnly }) => !lowOnly || answered === undefined || isLow(answered));
}

/** Every answer that is one, to a question they were asked; undefined without the first. */
export function readAnswers(questions: readonly Question[], raw: unknown): Answers | undefined {
	if (!isObject(raw)) return undefined;
	const [first] = questions;
	const start = readAnswer(first, raw[first.id]);
	if (start === undefined) return undefined;
	const answers: Record<string, Answer> = { [first.id]: start };
	for (const question of askedOf(questions, answers)) {
		const answer = readAnswer(question, raw[question.id]);
		if (answer !== undefined) answers[question.id] = answer;
	}
	return answers;
}

/** Whether every question they have to answer has one. */
export const answeredAll = (questions: readonly Question[], answers: Answers): boolean =>
	askedOf(questions, answers).every(({ id, skip }) => skip || answers[id] !== undefined);

/** The question after `after`; undefined at the end. */
export function nextQuestion(
	questions: readonly Question[],
	answers: Answers,
	after: string
): Question | undefined {
	const asked = askedOf(questions, answers);
	return asked[asked.findIndex(({ id }) => id === after) + 1];
}

/** How many people gave each answer to a question that has a set of them. */
export interface Tally {
	/** People who answered it. */
	people: number;
	/** Stars from five down, Yes then No, or the choices in their order. */
	counts: { value: number | boolean; n: number }[];
	/** Of the stars. */
	average?: number;
}

export function tally(question: Question, all: readonly Answers[]): Tally {
	const given = all.flatMap((answers) => answers[question.id] ?? []);
	const people = all.filter((answers) => answers[question.id] !== undefined).length;
	const values: (number | boolean)[] =
		question.kind === 'stars'
			? Array.from({ length: STARS }, (_, i) => STARS - i)
			: question.kind === 'yes-no'
				? [true, false]
				: question.choices.map((_, i) => i);
	const counts = values.map((value) => ({
		value,
		n: given.filter((each) => each === value).length
	}));
	if (question.kind !== 'stars' || !people) return { people, counts };
	const sum = counts.reduce((total, { value, n }) => total + Number(value) * n, 0);
	return { people, counts, average: sum / people };
}
