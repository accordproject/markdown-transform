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

import { CommonMarkTransformer } from './CommonMarkTransformer';
import { escapeText } from './CommonMarkUtils';

describe('CommonMarkUtils.escapeText', () => {
    it('escapes heading, list, and underscore markers on the first line', () => {
        expect(escapeText('# heading')).toEqual('\\# heading');
        expect(escapeText('## heading')).toEqual('\\## heading');
        expect(escapeText('1. item')).toEqual('1\\. item');
        expect(escapeText('- item')).toEqual('\\- item');
        expect(escapeText('_text_')).toEqual('\\_text_');
    });

    it('escapes heading markers at the start of lines after the first', () => {
        expect(escapeText('line one\n# not a heading')).toEqual('line one\n\\# not a heading');
        expect(escapeText('line one\n### not a heading')).toEqual('line one\n\\### not a heading');
        expect(escapeText('line one\r\n# not a heading')).toEqual('line one\r\n\\# not a heading');
    });

    it('escapes list and underscore markers at the start of lines after the first', () => {
        expect(escapeText('line one\n- not a list')).toEqual('line one\n\\- not a list');
        expect(escapeText('line one\n1. not a list')).toEqual('line one\n1\\. not a list');
        expect(escapeText('line one\n_not emphasis_')).toEqual('line one\n\\_not emphasis_');
    });

    it('preserves Paragraph/Text structure when roundtripping multiline text nodes', () => {
        const transformer = new CommonMarkTransformer();
        const cases = [
            'line one\n# not a heading',
            'line one\n- not a list',
            'line one\n1. not a list',
            'line one\n_not emphasis_',
        ];

        for (const text of cases) {
            const doc = transformer.fromMarkdown('placeholder');
            doc.nodes[0].nodes[0].text = text;
            const md = transformer.toMarkdown(doc);
            const reparsed = transformer.fromMarkdown(md);
            expect(reparsed.nodes).toHaveLength(1);
            expect(reparsed.nodes[0].$class).toEqual('org.accordproject.commonmark@0.5.0.Paragraph');
            expect(reparsed.nodes[0].nodes[0].$class).toEqual('org.accordproject.commonmark@0.5.0.Text');
        }
    });
});
