/** Data packs: word lists for the word games and questions for games of made-up answers. */
import {
	DATA_PACK_FORMAT,
	DATA_PACK_KIND,
	MAX_DATA_PACK_ABOUT,
	MAX_DATA_PACK_AUTHOR,
	MAX_DATA_PACK_NAME,
	MAX_GROUP_ENTRIES,
	MAX_GROUP_NAME,
	MAX_PACK_ANSWER,
	MAX_PACK_ARTICLE,
	MAX_PACK_GROUPS,
	MAX_PACK_QUESTION,
	MAX_PACK_WORD,
	type DataPack
} from '#lib/core/word-games/data-pack.ts';
import type { Question, QuestionKind } from '#lib/core/word-games/questions.ts';
import type { WordList } from '#lib/core/word-games/word-lists.ts';
import {
	aboutRow,
	authorRow,
	formatRow,
	ID_ROW,
	kindRow,
	many,
	nameRow,
	one,
	rows,
	type FileGuide
} from './guide.ts';

const groupId = {
	type: 'id',
	about: 'The same id as another list or kind adds to it.'
};

export const DATA_PACK_GUIDE: FileGuide = {
	about: 'Word lists for the word games, and questions with one true answer.',
	notes: [
		'A pack holds word lists, questions or both.',
		'A list with the id of another adds its words to it.'
	],
	limits: [
		{ name: 'Lists or kinds', value: `${MAX_PACK_GROUPS} at most of each` },
		{ name: 'Words or questions', value: `1 to ${MAX_GROUP_ENTRIES} in each` }
	],
	objects: [
		one(
			'',
			'The pack itself.',
			rows<DataPack>({
				kind: kindRow(DATA_PACK_KIND),
				format: formatRow(DATA_PACK_FORMAT),
				id: ID_ROW,
				name: nameRow(MAX_DATA_PACK_NAME),
				author: authorRow(MAX_DATA_PACK_AUTHOR),
				about: aboutRow(MAX_DATA_PACK_ABOUT),
				words: { type: 'list of word lists', optional: true, about: 'The word lists.' },
				questions: {
					type: 'list of kinds',
					optional: true,
					about: 'Questions, by the kind they are.'
				}
			})
		),
		many(
			'words',
			'One word list.',
			rows<WordList>({
				id: groupId,
				name: nameRow(MAX_GROUP_NAME),
				words: {
					type: 'list of text',
					about: `The words, ${MAX_PACK_WORD} characters each at most.`
				}
			})
		),
		many(
			'questions',
			'One kind of question.',
			rows<QuestionKind>({
				id: groupId,
				name: nameRow(MAX_GROUP_NAME),
				questions: { type: 'list of questions', about: 'Its questions.' }
			})
		),
		many(
			'questions.questions',
			'One question.',
			rows<Question>({
				question: {
					type: 'text',
					about: `What is asked, ${MAX_PACK_QUESTION} characters at most.`
				},
				answer: {
					type: 'text',
					about: `The one true answer, ${MAX_PACK_ANSWER} characters at most.`
				},
				item: {
					type: 'text',
					optional: true,
					about: 'Its Wikidata item, such as Q42, to link where the answer can be read.'
				},
				article: {
					type: 'text',
					optional: true,
					about: `Its English Wikipedia article’s title, ${MAX_PACK_ARTICLE} characters at most.`
				}
			})
		)
	],
	example: {
		kind: DATA_PACK_KIND,
		format: DATA_PACK_FORMAT,
		id: 'harbour',
		name: 'Harbour words',
		author: 'A. Sailor',
		about: 'Boats and the sea.',
		words: [{ id: 'boats', name: 'Boats', words: ['Canoe', 'Ferry', 'Yacht'] }],
		questions: [
			{
				id: 'sea',
				name: 'The sea',
				questions: [
					{
						question: 'What is the left side of a ship called?',
						answer: 'Port',
						item: 'Q13091012',
						article: 'Port and starboard'
					}
				]
			}
		]
	}
};
