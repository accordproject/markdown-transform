/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import * as fs from 'fs';
import { diff } from 'jest-diff';
import { CommonMarkTransformer } from './CommonMarkTransformer';
import * as CommonMarkModel from './externalModels/CommonMarkModel';

let commonMark: CommonMarkTransformer;

expect.extend({
    toMarkdownRoundtrip(markdownText: string) {
        const json1 = commonMark.fromMarkdown(markdownText);
        const newMarkdown = commonMark.toMarkdown(json1);
        const json2 = commonMark.fromMarkdown(newMarkdown);
        const pass = JSON.stringify(json1) === JSON.stringify(json2);

        const message = pass
            ? () =>
                this.utils.matcherHint(`toMarkdownRoundtrip - ${markdownText} -> ${newMarkdown}`, undefined, undefined, undefined) +
                '\n\n' +
                `Expected: ${this.utils.printExpected(json1)}\n` +
                `Received: ${this.utils.printReceived(json2)}`
            : () => {
                const diffString = diff(json1, json2, {
                    expand: true,
                });
                return (
                    this.utils.matcherHint(`toMarkdownRoundtrip - ${JSON.stringify(markdownText)} -> ${JSON.stringify(newMarkdown)}`, undefined, undefined, undefined) +
                    '\n\n' +
                    (diffString && diffString.includes('- Expect')
                        ? `Difference:\n\n${diffString}`
                        : `Expected: ${this.utils.printExpected(json1)}\n` +
                        `Received: ${this.utils.printReceived(json2)}`)
                );
            };

        return { actual: markdownText, message, pass };
    },
});

beforeAll(() => {
    commonMark = new CommonMarkTransformer();
});

/**
 * Get the name and contents of all markdown test files
 */
function getMarkdownFiles(): [string, string][] {
    const result: [string, string][] = [];
    const files = fs.readdirSync(__dirname + '/../test/data');

    files.forEach(function (file) {
        if (file.endsWith('.md')) {
            const contents = fs.readFileSync(__dirname + '/../test/data/' + file, 'utf8');
            result.push([file, contents]);
        }
    });

    return result;
}

describe('markdown', () => {
    getMarkdownFiles().forEach(([file, markdownText]) => {
        it(`converts ${file} to concerto JSON`, () => {
            const json = commonMark.fromMarkdown(markdownText);
            expect(json).toMatchSnapshot();
        });

        it(`roundtrips ${file}`, () => {
            expect(markdownText).toMarkdownRoundtrip();
        });
    });
});

describe('to plain text', () => {
    getMarkdownFiles().forEach(([file, markdownText]) => {
        it(file, () => {
            const json = commonMark.fromMarkdown(markdownText);
            const unformat = commonMark.removeFormatting(json);
            const md = commonMark.toMarkdown(unformat, { plainText: true });
            expect(md).toMatchSnapshot();
        });
    });
});

describe('escaping text', () => {
    const TEXT = `${CommonMarkModel.NAMESPACE}.Text`;
    const toMarkdown = (markdownText: string) => commonMark.toMarkdown(commonMark.fromMarkdown(markdownText));
    // the Text nodes of the first block, after a roundtrip
    const textsAfterRoundtrip = (markdownText: string) => commonMark.fromMarkdown(toMarkdown(markdownText))
        .nodes[0].nodes.filter((node: any) => node.$class === TEXT).map((node: any) => node.text);

    it.each([
        ['brackets', '\\[not a link\\](/foo)', '[not a link](/foo)'],
        ['a tag opener at the start of a line', '\\<div class="note"> stays text', '<div class="note"> stays text'],
        ['a backslash before emphasis', '\\\\*emphasis*', '\\'],
        ['a setext underline', 'Foo\n\\---', '---'],
        ['a single equals sign', 'Foo\n\\=', '='],
        ['a dash after a hard line break', 'Foo\\\n\\-', '-'],
    ])('keeps %s as text', (_name, markdownText, text) => {
        expect(markdownText).toMarkdownRoundtrip();
        expect(textsAfterRoundtrip(markdownText)).toContain(text);
    });

    it('keeps a setext underline as text in a block quote and a heading', () => {
        expect('> Foo\n> \\---').toMarkdownRoundtrip();
        expect(toMarkdown('> Foo\n> \\---')).toBe('> Foo\n> \\---');
        expect('# \\---').toMarkdownRoundtrip();
    });

    it('leaves a dash alone when it does not start a line', () => {
        expect(toMarkdown('**A**-**B** and *x*=*y*')).toBe('**A**-**B** and *x*=*y*');
        const json = {
            $class: `${CommonMarkModel.NAMESPACE}.Document`,
            xmlns: 'http://commonmark.org/xml/1.0',
            nodes: [{
                $class: `${CommonMarkModel.NAMESPACE}.Paragraph`,
                nodes: [{ $class: TEXT, text: '2026' }, { $class: TEXT, text: '-' }, { $class: TEXT, text: '2027' }],
            }],
        };
        expect(commonMark.toMarkdown(json)).toBe('2026-2027');
    });

    it('adds no new escapes to plain text', () => {
        const toPlainText = (markdownText: string) =>
            commonMark.toMarkdown(commonMark.removeFormatting(commonMark.fromMarkdown(markdownText)), { plainText: true });
        expect(toPlainText('Signed by \\[Party A\\] in C:\\\\docs')).toBe('Signed by [Party A] in C:\\docs');
        expect(toPlainText('Foo\n\\---\n\n**A**-**B**')).toBe('Foo\n---\n\nA-B');
    });

    it('leaves < alone when it cannot start a tag', () => {
        expect(toMarkdown('a < b and [1, 2]')).toBe('a < b and \\[1, 2\\]');
    });

    it('reads escaped brackets in image alt text', () => {
        const json = commonMark.fromMarkdown('![a \\[b\\]](x)');
        expect(json.nodes[0].nodes[0].nodes).toEqual([{ $class: TEXT, text: 'a [b]' }]);
        expect('![a \\[b\\]](x)').toMarkdownRoundtrip();
    });
});

describe('readme', () => {
    it('transformer should have a serializer', () => {
        expect(commonMark.getSerializer()).toBeTruthy();
    });

    it('converts example1 to CommonMark DOM', () => {
        const json = commonMark.fromMarkdown('# Heading\n\nThis is some `code`.\n\nFin.');
        expect(json).toMatchSnapshot();
        json.nodes[0].nodes[0].text = 'My New Heading';
        const newMarkdown = commonMark.toMarkdown(json);
        expect(newMarkdown).toMatchSnapshot();
    });
});

describe('acceptance', () => {
    it('converts acceptance to CommonMark DOM', () => {
        const markdownText = fs.readFileSync(__dirname + '/../test/data/acceptance.md', 'utf8');
        const json = commonMark.fromMarkdown(markdownText);
        expect(json).toMatchSnapshot();
        const newMarkdown = commonMark.toMarkdown(json);
        expect(newMarkdown).toMatchSnapshot();
    });
});
