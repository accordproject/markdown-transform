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
import * as path from 'path';
import MarkdownIt from 'markdown-it';
import MarkdownItTemplate = require('./index');

const mdit = new MarkdownIt({ html: true }).use(MarkdownItTemplate);
const dataDir = path.join(__dirname, '..', 'test', 'data');

const withPosition = (tokens: any[]): any[] =>
    tokens.flatMap((token) => [...(token.position ? [token] : []), ...withPosition(token.children ?? [])]);

/** The source text at each position, with the line and column where it starts */
const tagsOf = (source: string): string[] => {
    const lines = source.split('\n');
    return withPosition(mdit.parse(source, {})).map(({ position: { start, end } }) => {
        const text = lines.slice(start.line - 1, end.line);
        text[text.length - 1] = text[text.length - 1].slice(0, end.column - 1);
        text[0] = text[0].slice(start.column - 1);
        return `${start.line}:${start.column} ${text.join('\n')}`;
    });
};

describe('#template_position', () => {
    it.each([
        ['a paragraph', 'Hi\n\nText: {{name}} end', ['3:7 {{name}}']],
        ['the second line of a paragraph', 'one\n  two {{name}}', ['2:7 {{name}}']],
        ['a formula and a formatted variable', '{{% return 1 %}} {{date as "D MMM"}}', ['1:1 {{% return 1 %}}', '1:18 {{date as "D MMM"}}']],
        ['a tag over two lines', 'Hi {{name\n  as "D"}}', ['1:4 {{name\n  as "D"}}']],
        ['a heading', '## The {{name}} ##', ['1:8 {{name}}']],
        ['a setext heading', 'The {{name}}\n===', ['1:5 {{name}}']],
        ['a nested list', '- one\n  1. two {{name}}\n\n     three {{name}}', ['2:10 {{name}}', '4:12 {{name}}']],
        ['a list indented with tabs', '- one\n\ttwo {{name}}', ['2:6 {{name}}']],
        ['a quote', '> one\n> > two {{name}}\nlazy {{name}}', ['2:9 {{name}}', '3:6 {{name}}']],
        ['emphasis and a link', '**{{name}}** [_{{name}}_](x)', ['1:3 {{name}}', '1:16 {{name}}']],
        ['text after the same characters in code', '`{{name}}` \\{{name}} {{name}}', ['1:22 {{name}}']],
        ['cells with the same text', '| a | b |\n|---|---|\n| {{name}} | {{name}} |', ['3:3 {{name}}', '3:14 {{name}}']],
        ['cells with escaped pipes', '| a | b |\n|---|---|\n| \\| {{name}} | \\| {{name}} |', ['3:6 {{name}}', '3:20 {{name}}']],
        ['a paragraph that starts with a no-break space', '\u00a0\nHi {{name}}', ['2:4 {{name}}']],
    ])('should find tags in %s', (_, source, expected) => {
        expect(tagsOf(source)).toEqual(expected);
    });

    it('should find blocks and the tags in them', () => {
        expect(tagsOf([
            '{{#clause payment}}',
            'Pay {{amount}}{{#if late}} plus {{fee}}{{else}}.{{/if}}',
            '',
            '> {{#ulist items}}',
            '> {{label}}',
            '> {{/ulist}}',
            '{{/clause}}',
        ].join('\n'))).toEqual([
            '1:1 {{#clause payment}}',
            '2:5 {{amount}}', '2:15 {{#if late}}', '2:33 {{fee}}', '2:40 {{else}}',
            '4:3 {{#ulist items}}',
            '5:3 {{label}}',
        ]);
    });

    it('should count the lines of a source with Windows line endings', () => {
        const [token] = withPosition(mdit.parse('one\r\n\r\ntwo {{name}}\r\n', {}));
        expect(token.position).toEqual({ start: { line: 3, column: 5 }, end: { line: 3, column: 13 } });
    });

    it('should use the whole block for a tag in the alt text of an image', () => {
        const [token] = withPosition(mdit.parse('one\n\nSee ![{{name}}](a.png)', {}));
        expect(token.position).toEqual({ start: { line: 3, column: 1 }, end: { line: 3, column: 23 } });
    });

    it('should set the same positions when the plugin is used twice', () => {
        const twice = new MarkdownIt({ html: true }).use(MarkdownItTemplate).use(MarkdownItTemplate);
        const source = '{{#clause payment}}\nPay {{amount}}\n{{/clause}}';
        const positions = (parser: MarkdownIt) => withPosition(parser.parse(source, {})).map((token) => token.position);
        expect(positions(twice)).toEqual(positions(mdit));
    });

    it('should not add the position to the serialized tokens', () => {
        const [token] = withPosition(mdit.parse('{{name}}', {}));
        expect(Object.keys(token)).not.toContain('position');
        expect(JSON.stringify(token)).not.toContain('position');
    });

    it.each(fs.readdirSync(dataDir).filter((file) => file.endsWith('.tem.md')))('should only return tags for %s', (file) => {
        const source = fs.readFileSync(path.join(dataDir, file), 'utf8').replace(/\r/g, '');
        tagsOf(source).forEach((tag) => expect(tag).toMatch(/^\d+:\d+ \{\{[^{}]*\}\}$/));
    });
});
