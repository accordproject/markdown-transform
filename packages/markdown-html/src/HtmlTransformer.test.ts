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
import { CiceroMarkTransformer } from '@accordproject/markdown-cicero';
import { CommonMarkModel } from '@accordproject/markdown-common';
import { HtmlTransformer } from './HtmlTransformer';

let htmlTransformer: HtmlTransformer;
let ciceroTransformer: CiceroMarkTransformer;

function normalizeNLs(input: string): string {
    return input.replace(/\r/gm, '');
}

beforeAll(() => {
    htmlTransformer = new HtmlTransformer();
    ciceroTransformer = new CiceroMarkTransformer();
});

function getMarkdownFiles(): [string, string][] {
    const result: [string, string][] = [];
    const files = fs.readdirSync(__dirname + '/../test/data/markdown');

    files.forEach(function (file) {
        if (file.endsWith('.md')) {
            const contents = fs.readFileSync(__dirname + '/../test/data/markdown/' + file, 'utf8');
            result.push([file, contents]);
        }
    });

    return result;
}

describe('markdown <-> html', () => {
    getMarkdownFiles().forEach(([file, markdownText]) => {
        it(`converts ${file} to html`, () => {
            const json = ciceroTransformer.fromMarkdown(markdownText);
            expect(json).toMatchSnapshot();
            const html = htmlTransformer.toHtml(json);
            expect(html).toMatchSnapshot();
            const ciceroMarkDom = htmlTransformer.toCiceroMark(html);
            expect(ciceroMarkDom).toEqual(json);
        });
    });

    it('converts unwrapped <li> to html', () => {
        const ciceroMarkDom = htmlTransformer.toCiceroMark('<p>Hello</p><li>list item</li><p>World.</p>');
        expect(ciceroMarkDom).toMatchSnapshot();
        const md = ciceroTransformer.toMarkdown(ciceroMarkDom);
        expect(md).toMatchSnapshot();
    });
});

describe('html table deserialization', () => {
    const commonmarkNamespace = CommonMarkModel.NAMESPACE;

    it('deserializes a table caption before the table', () => {
        const ciceroMarkDom = htmlTransformer.toCiceroMark(`
            <table>
                <caption>Employee Details</caption>
                <thead>
                    <tr><th>Name</th><th>Role</th></tr>
                </thead>
                <tbody>
                    <tr><td>Ada</td><td>Engineer</td></tr>
                </tbody>
            </table>
        `);

        expect(ciceroMarkDom.nodes).toHaveLength(2);
        expect(ciceroMarkDom.nodes[0]).toEqual({
            $class: `${commonmarkNamespace}.Paragraph`,
            nodes: [
                {
                    $class: `${commonmarkNamespace}.Strong`,
                    nodes: [{ $class: `${commonmarkNamespace}.Text`, text: 'Employee Details' }],
                },
            ],
        });
        expect(ciceroMarkDom.nodes[1].$class).toBe(`${commonmarkNamespace}.Table`);
    });

    it('flattens block content in a caption to inline-only Strong children', () => {
        const ciceroMarkDom = htmlTransformer.toCiceroMark(`
            <table>
                <caption><p>See <em>also</em></p></caption>
                <thead>
                    <tr><th>Name</th></tr>
                </thead>
                <tbody>
                    <tr><td>Ada</td></tr>
                </tbody>
            </table>
        `);

        expect(ciceroMarkDom.nodes).toHaveLength(2);
        const strong = ciceroMarkDom.nodes[0].nodes[0];
        expect(strong.$class).toBe(`${commonmarkNamespace}.Strong`);
        strong.nodes.forEach((child: any) => {
            expect(child.$class).not.toBe(`${commonmarkNamespace}.Paragraph`);
        });
        expect(strong.nodes).toEqual([
            { $class: `${commonmarkNamespace}.Text`, text: 'See ' },
            {
                $class: `${commonmarkNamespace}.Emph`,
                nodes: [{ $class: `${commonmarkNamespace}.Text`, text: 'also' }],
            },
        ]);
        expect(ciceroMarkDom.nodes[1].$class).toBe(`${commonmarkNamespace}.Table`);
    });

    it('does not leak a caption node when it appears outside a table', () => {
        const ciceroMarkDom = htmlTransformer.toCiceroMark('<caption>Orphan caption</caption>');
        ciceroMarkDom.nodes.forEach((n: any) => expect(typeof n.$class).toBe('string'));
        expect(ciceroMarkDom.nodes.some((n: any) => n.type === 'caption')).toBe(false);
    });

    it('normalizes whitespace in table cells', () => {
        const ciceroMarkDom = htmlTransformer.toCiceroMark(`
            <table>
                <tbody>
                    <tr>
                        <td>
                            First
                            Second
                        </td>
                    </tr>
                </tbody>
            </table>
        `);

        const cellNodes = ciceroMarkDom.nodes[0].nodes[0].nodes[0].nodes[0].nodes;
        expect(cellNodes).toEqual([{ $class: `${commonmarkNamespace}.Text`, text: 'First Second' }]);
    });

    it('promotes tbody rows with header cells to table head when thead is missing', () => {
        const ciceroMarkDom = htmlTransformer.toCiceroMark(`
            <table>
                <tbody>
                    <tr><th>Name</th><th>Role</th></tr>
                    <tr><td>Ada</td><td>Engineer</td></tr>
                </tbody>
            </table>
        `);

        const table = ciceroMarkDom.nodes[0];
        expect(table.nodes).toHaveLength(2);
        expect(table.nodes[0].$class).toBe(`${commonmarkNamespace}.TableHead`);
        expect(table.nodes[0].nodes[0].nodes.map((cell: any) => cell.$class)).toEqual([
            `${commonmarkNamespace}.HeaderCell`,
            `${commonmarkNamespace}.HeaderCell`,
        ]);
        expect(table.nodes[1].$class).toBe(`${commonmarkNamespace}.TableBody`);
        expect(table.nodes[1].nodes).toHaveLength(1);
    });

    it('keeps tables without captions as a single table node', () => {
        const ciceroMarkDom = htmlTransformer.toCiceroMark(`
            <table>
                <thead>
                    <tr><th>Name</th><th>Role</th></tr>
                </thead>
                <tbody>
                    <tr><td>Ada</td><td>Engineer</td></tr>
                </tbody>
            </table>
        `);

        expect(ciceroMarkDom.nodes).toHaveLength(1);
        expect(ciceroMarkDom.nodes[0].$class).toBe(`${commonmarkNamespace}.Table`);
    });
});

function getCiceroMarkFiles(): [string, string][] {
    const result: [string, string][] = [];
    const files = fs.readdirSync(__dirname + '/../test/data/ciceromark');

    files.forEach(function (file) {
        if (file.endsWith('.json')) {
            const contents = normalizeNLs(fs.readFileSync(__dirname + '/../test/data/ciceromark/' + file, 'utf8'));
            result.push([file, contents]);
        }
    });

    return result;
}

describe('ciceromark <-> html', () => {
    getCiceroMarkFiles().forEach(([file, jsonText]) => {
        it(`converts ${file} to and from CiceroMark`, () => {
            const value = JSON.parse(jsonText);
            const html = htmlTransformer.toHtml(value);

            expect(html).toMatchSnapshot();

            const expectedHtml = normalizeNLs(fs.readFileSync(__dirname + '/../test/data/ciceromark/' + file.replace(/.json$/, '.html'), 'utf8'));
            expect(expectedHtml).toMatchSnapshot();

            const expectedCiceroMarkValue = htmlTransformer.toCiceroMark(expectedHtml);
            expect(expectedCiceroMarkValue).toMatchSnapshot();

            expect(html).toEqual(expectedHtml);
            expect(expectedCiceroMarkValue).toEqual(value);
        });
    });
});

describe('renderVariableValue - relationship variables', () => {
    it('extracts identifier from a quoted resource URI value', () => {
        const ciceroMarkJson = {
            '$class': 'org.accordproject.commonmark@0.5.0.Document',
            'xmlns': 'http://commonmark.org/xml/1.0',
            'nodes': [{
                '$class': 'org.accordproject.commonmark@0.5.0.Paragraph',
                'nodes': [{
                    '$class': 'org.accordproject.ciceromark@0.6.0.Variable',
                    'value': '"resource:org.accordproject.organization@0.2.0.Organization#Party A"',
                    'identifiedBy': 'identifier',
                    'name': 'buyer',
                    'elementType': 'org.accordproject.organization@0.2.0.Organization',
                }],
            }],
        };
        const html = htmlTransformer.toHtml(ciceroMarkJson);
        expect(html).toContain('>Party A<');
        expect(html).not.toContain('resource:');
    });

    it('leaves primitive variable values unchanged', () => {
        const ciceroMarkJson = {
            '$class': 'org.accordproject.commonmark@0.5.0.Document',
            'xmlns': 'http://commonmark.org/xml/1.0',
            'nodes': [{
                '$class': 'org.accordproject.commonmark@0.5.0.Paragraph',
                'nodes': [{
                    '$class': 'org.accordproject.ciceromark@0.6.0.Variable',
                    'value': '"Widgets"',
                    'name': 'deliverable',
                    'elementType': 'String',
                }],
            }],
        };
        const html = htmlTransformer.toHtml(ciceroMarkJson);
        expect(html).toContain('>"Widgets"<');
    });

    it('handles bare (unquoted) resource URI values', () => {
        const ciceroMarkJson = {
            '$class': 'org.accordproject.commonmark@0.5.0.Document',
            'xmlns': 'http://commonmark.org/xml/1.0',
            'nodes': [{
                '$class': 'org.accordproject.commonmark@0.5.0.Paragraph',
                'nodes': [{
                    '$class': 'org.accordproject.ciceromark@0.6.0.Variable',
                    'value': 'resource:org.accordproject.organization@0.2.0.Organization#Party B',
                    'identifiedBy': 'identifier',
                    'name': 'seller',
                    'elementType': 'org.accordproject.organization@0.2.0.Organization',
                }],
            }],
        };
        const html = htmlTransformer.toHtml(ciceroMarkJson);
        expect(html).toContain('>Party B<');
        expect(html).not.toContain('resource:');
    });
});

describe('html escaping', () => {
    const body = (markdown: string): string => {
        const html = htmlTransformer.toHtml(ciceroTransformer.fromMarkdown(markdown));
        return html.split('<div class="document">\n')[1].split('</div>\n</body>')[0];
    };

    it.each([
        ['escaped markup in text', 'a &lt;b&gt; &amp; c', '<p>a &lt;b&gt; &amp; c</p>\n'],
        ['markup in inline code', 'Use `<b>` and `a && b`.', '<p>Use <code>&lt;b&gt;</code> and <code>a &amp;&amp; b</code>.</p>\n'],
        ['markup in a code block', '```\n<script>alert(1)</script>\n```', '<pre class="code_block"><code>&lt;script&gt;alert(1)&lt;/script&gt;\n</code></pre>\n'],
        ['quotes in a link title', '[a](http://x.com/?q=1&r=2 "say \\"hi\\" <now>")', '<p><a href="http://x.com/?q=1&amp;r=2" title="say &quot;hi&quot; &lt;now&gt;">a</a></p>\n'],
        ['quotes in an image title', '![a](a.png "say \\"hi\\"")', '<p><img src="a.png" title="say &quot;hi&quot;"/></p>\n'],
    ])('escapes %s', (_, markdown, expected) => {
        expect(body(markdown)).toBe(expected);
    });

    it.each([
        ['escaped markup in text', 'a &lt;b&gt; &amp; c'],
        ['markup in inline code', 'Use `<b>` and `a && b`.'],
        ['markup in a code block', '```\n<script>alert(1)</script>\n```'],
        ['quotes in a link title', '[a](http://x.com/?q=1&r=2 "say \\"hi\\" <now>")'],
    ])('roundtrips %s back to CiceroMark', (_, markdown) => {
        const json = ciceroTransformer.fromMarkdown(markdown);
        expect(htmlTransformer.toCiceroMark(htmlTransformer.toHtml(json))).toEqual(json);
    });

    it('keeps raw inline html as html', () => {
        expect(body('a <b>bold</b> c')).toBe('<p>a <span class="html_inline"><b></span>bold<span class="html_inline"></b></span> c</p>\n');
    });

    it('escapes markup in variable and formula values', () => {
        const ciceroMarkJson = {
            '$class': 'org.accordproject.commonmark@0.5.0.Document',
            'xmlns': 'http://commonmark.org/xml/1.0',
            'nodes': [{
                '$class': 'org.accordproject.commonmark@0.5.0.Paragraph',
                'nodes': [{
                    '$class': 'org.accordproject.ciceromark@0.6.0.Variable',
                    'value': '<b>x</b>',
                    'name': 'buyer',
                    'elementType': 'String',
                }, {
                    '$class': 'org.accordproject.ciceromark@0.6.0.FormattedVariable',
                    'value': 'a & b',
                    'name': 'amount',
                    'elementType': 'Double',
                    'format': '0.00"x',
                }, {
                    '$class': 'org.accordproject.ciceromark@0.6.0.EnumVariable',
                    'value': '<i>gold</i>',
                    'name': 'tier',
                    'elementType': 'String',
                    'enumValues': ['gold'],
                }, {
                    '$class': 'org.accordproject.ciceromark@0.6.0.Formula',
                    'name': 'total',
                    'value': '<script>1</script>',
                }],
            }],
        };
        const html = htmlTransformer.toHtml(ciceroMarkJson);
        expect(html).toContain('>&lt;b&gt;x&lt;/b&gt;<');
        expect(html).toContain('>a &amp; b<');
        expect(html).toContain('format="0.00&quot;x"');
        expect(html).toContain('>&lt;i&gt;gold&lt;/i&gt;<');
        expect(html).toContain('>&lt;script&gt;1&lt;/script&gt;<');
        expect(html).not.toContain('<b>x</b>');
        expect(htmlTransformer.toCiceroMark(html)).toEqual(ciceroMarkJson);
    });
});

describe('variable path', () => {
    const doc = (variables: any[]) => ({
        '$class': 'org.accordproject.commonmark@0.5.0.Document',
        'xmlns': 'http://commonmark.org/xml/1.0',
        'nodes': [{ '$class': 'org.accordproject.commonmark@0.5.0.Paragraph', 'nodes': variables }],
    });

    it('round-trips the path of variables that share a name', () => {
        const ciceroMarkJson = doc([
            { '$class': 'org.accordproject.ciceromark@0.6.0.Variable', 'name': 'partyId', 'value': '"Me"', 'elementType': 'String', 'path': '$[\'licensee\'][\'partyId\']' },
            { '$class': 'org.accordproject.ciceromark@0.6.0.Variable', 'name': 'partyId', 'value': '"You"', 'elementType': 'String', 'path': '$[\'licensor\'][\'partyId\']' },
        ]);
        const html = htmlTransformer.toHtml(ciceroMarkJson);
        expect(html).toContain('path="$[\'licensee\'][\'partyId\']"');
        expect(html).toContain('path="$[\'licensor\'][\'partyId\']"');
        expect(htmlTransformer.toCiceroMark(html)).toEqual(ciceroMarkJson);
    });

    it('round-trips the path of formatted and enum variables', () => {
        const ciceroMarkJson = doc([
            { '$class': 'org.accordproject.ciceromark@0.6.0.FormattedVariable', 'name': 'signedAt', 'value': '01/15/2024', 'format': 'MM/DD/YYYY', 'path': '$[\'parties\'][0][\'signedAt\']' },
            { '$class': 'org.accordproject.ciceromark@0.6.0.EnumVariable', 'name': 'role', 'value': 'BUYER', 'enumValues': ['BUYER', 'SELLER'], 'path': '$[\'parties\'][1][\'role\']' },
        ]);
        expect(htmlTransformer.toCiceroMark(htmlTransformer.toHtml(ciceroMarkJson))).toEqual(ciceroMarkJson);
    });

    it('escapes quotes and ampersands in the path attribute', () => {
        const ciceroMarkJson = doc([
            { '$class': 'org.accordproject.ciceromark@0.6.0.Variable', 'name': 'x', 'value': '1', 'path': '$[\'a"&b\']' },
        ]);
        const html = htmlTransformer.toHtml(ciceroMarkJson);
        expect(html).toContain('path="$[\'a&quot;&amp;b\']"');
        expect(htmlTransformer.toCiceroMark(html)).toEqual(ciceroMarkJson);
    });

    it('omits the path attribute when a variable has no path', () => {
        const html = htmlTransformer.toHtml(doc([{ '$class': 'org.accordproject.ciceromark@0.6.0.Variable', 'name': 'x', 'value': '1' }]));
        expect(html).not.toContain('path=');
    });
});
