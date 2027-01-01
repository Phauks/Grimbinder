import type { Answer, Question } from '#lib/core/surveys/questions.ts';
import type { ShownAnswer } from '#lib/core/surveys/survey.ts';

interface Words {
	done: string;
	device: string;
	version: string;
	yes: string;
	no: string;
}

/** An answer in words, as the admin wrote the choices; '' for none. */
export function answerWords(
	{ choices }: Question,
	answer: Answer | undefined,
	{ yes, no }: Pick<Words, 'yes' | 'no'>
): string {
	if (answer === undefined) return '';
	if (typeof answer === 'boolean') return answer ? yes : no;
	if (Array.isArray(answer)) return answer.map((i) => choices[i]).join(', ');
	return typeof answer === 'number' && choices.length ? choices[answer] : String(answer);
}

/** What people wrote must never run: a spreadsheet takes a cell that starts so for a formula. */
const cell = (text: string): string => {
	const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
	return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

/** Every answer, a row each, as a spreadsheet reads it; nobody's name is in it. */
export function answerList(
	questions: readonly Question[],
	answers: readonly ShownAnswer[],
	words: Words
): string {
	const rows = answers.map((each) => [
		...questions.map((question) => answerWords(question, each.answers[question.id], words)),
		each.done ? words.yes : words.no,
		each.device,
		each.version
	]);
	const heads = [...questions.map(({ ask }) => ask), words.done, words.device, words.version];
	return [heads, ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
