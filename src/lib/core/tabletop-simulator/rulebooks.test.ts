import { expect, it } from 'vitest';
import { rulebooksIn } from './rulebooks.ts';

const pdf = (Nickname: string, PDFUrl: string, PDFPage = 0) => ({
	Name: 'Custom_PDF',
	Nickname,
	CustomPDF: { PDFUrl, PDFPage, PDFPassword: '' }
});

it("finds a table's PDFs, in its bags too, each once and where it was left open", () => {
	const json = {
		ObjectStates: [
			pdf('[b]Rules[/b]', 'http://cloud-3.steamusercontent.com/ugc/1/AB/', 2),
			{ Name: 'Bag', ContainedObjects: [pdf('', 'https://books.example/more.pdf')] },
			pdf('Again', 'https://books.example/more.pdf'),
			pdf('Broken', 'file:///C:/rules.pdf'),
			{ Name: 'Card', CustomPDF: { PDFUrl: 'https://books.example/no.pdf' } }
		]
	};
	expect(rulebooksIn(json)).toEqual([
		{ name: 'Rules', link: 'https://steamusercontent-a.akamaihd.net/ugc/1/AB/', page: 3 },
		{ link: 'https://books.example/more.pdf' }
	]);
});
