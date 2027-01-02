import { describe, expect, it } from 'vitest';
import { readXml, writeXml } from './xml.ts';

describe("a maker's XML", () => {
	it('is read with what is in it, whatever the quotes, and without its comments', () => {
		const [panel, more] = readXml(`<!-- <Text>Old</Text> -->
			<Panel id="main" color='#fff'>
				<Text text="A > B &amp; C"/>
				<Button onClick="deal(a, 'b')">Deal &lt;b&gt;now&lt;/b&gt;</Button>
			</Panel><Image image="x" />`);
		expect(panel).toMatchObject({ tag: 'Panel', attributes: { id: 'main', color: '#fff' } });
		expect(panel.children.map(({ tag }) => tag)).toEqual(['Text', 'Button']);
		expect(panel.children[0].attributes.text).toBe('A > B & C');
		expect(panel.children[1]).toMatchObject({
			text: 'Deal <b>now</b>',
			attributes: { onClick: "deal(a, 'b')" }
		});
		expect(more.tag).toBe('Image');
		expect(readXml(writeXml([panel]))).toEqual([panel]);
	});

	it('is read as far as it goes when a tag is left open or is no tag', () => {
		const [panel, text] = readXml('<Panel><Text>1 < 2</Panel></Button><Text>after</Text><');
		expect(panel.children[0].text.replaceAll(' ', '')).toBe('12');
		expect(text.text).toBe('after');
		expect(readXml('')).toEqual([]);
	});
});
