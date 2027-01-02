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

import { getAttr } from './CommonMarkUtils';
import { FromMarkdownIt } from './FromMarkdownIt';
import * as CommonMarkModel from './externalModels/CommonMarkModel';

const inlines = [{
    'type': 'text',
    'tag': '',
    'attrs': null,
    'map': null,
    'nesting': 0,
    'level': 0,
    'children': null,
    'content': 'This is some text.',
    'markup': '',
    'info': '',
    'meta': null,
    'block': false,
    'hidden': false,
}];
const tokens = (inlines: any[]) => [{
    'type': 'paragraph_open',
    'tag': 'p',
    'attrs': null,
    'map': [0, 1],
    'nesting': 1,
    'level': 0,
    'children': null,
    'content': '',
    'markup': '',
    'info': '',
    'meta': null,
    'block': true,
    'hidden': false,
}, {
    'type': 'inline',
    'tag': '',
    'attrs': null,
    'map': [0, 1],
    'nesting': 0,
    'level': 1,
    'children': inlines,
    'content': 'This is some text.',
    'markup': '',
    'info': '',
    'meta': null,
    'block': true,
    'hidden': false,
}, {
    'type': 'paragraph_close',
    'tag': 'p',
    'attrs': null,
    'map': null,
    'nesting': -1,
    'level': 0,
    'children': null,
    'content': '',
    'markup': '',
    'info': '',
    'meta': null,
    'block': true,
    'hidden': false,
}];
const expected = {
    '$class': `${CommonMarkModel.NAMESPACE}.Document`,
    'xmlns': 'http://commonmark.org/xml/1.0',
    'nodes': [{
        '$class': `${CommonMarkModel.NAMESPACE}.Paragraph`,
        'nodes': [{
            '$class': `${CommonMarkModel.NAMESPACE}.Text`,
            'text': 'This is some text.',
        }],
    }],
};

const rules: any = { inlines: {}, blocks: {} };
const ifOpenRule = {
    tag: 'ConditionalDefinition',
    leaf: false,
    open: true,
    close: false,
    enter: (node: any, token: any) => {
        node.name = getAttr(token.attrs, 'name', null);
        node.whenTrue = null;
        node.whenFalse = null;
    },
    skipEmpty: false,
};
const ifCloseRule = {
    tag: 'ConditionalDefinition',
    leaf: false,
    open: false,
    close: true,
    exit: (node: any) => {
        if (node.whenTrue) {
            node.whenFalse = node.nodes ? node.nodes : [];
        } else {
            node.whenTrue = node.nodes ? node.nodes : [];
            node.whenFalse = [];
        }
        delete node.nodes;
    },
    skipEmpty: false,
};
rules.inlines.inline_block_if_open = ifOpenRule;
rules.inlines.inline_block_if_close = ifCloseRule;

describe('FromMarkdownIt', () => {
    it('#constructor', () => {
        const fromMarkdownIt = new FromMarkdownIt(rules);
        expect(fromMarkdownIt).toBeTruthy();
    });

    it('#toCommonMark', () => {
        const fromMarkdownIt = new FromMarkdownIt(rules);
        const commonMark = fromMarkdownIt.toCommonMark(tokens(inlines));
        expect(commonMark).toEqual(expected);
    });

    it('#toCommonMark (wrong block)', () => {
        const fromMarkdownIt = new FromMarkdownIt(rules);
        const wrongToken = {
            'type': 'foo',
            'tag': 'p',
            'attrs': null,
            'map': [0, 1],
            'nesting': 1,
            'level': 0,
            'children': null,
            'content': '',
            'markup': '',
            'info': '',
            'meta': null,
            'block': true,
            'hidden': false,
        };
        expect(() => {
            return fromMarkdownIt.toCommonMark(tokens(inlines).concat([wrongToken]));
        }).toThrow('Unknown block type foo');
    });

    it('#toCommonMark (wrong inline)', () => {
        const fromMarkdownIt = new FromMarkdownIt(rules);
        const wrongToken = {
            'type': 'foo',
            'tag': 'p',
            'attrs': null,
            'map': [0, 1],
            'nesting': 1,
            'level': 0,
            'children': null,
            'content': '',
            'markup': '',
            'info': '',
            'meta': null,
            'block': true,
            'hidden': false,
        };
        expect(() => {
            return fromMarkdownIt.toCommonMark(tokens(inlines.concat([wrongToken])));
        }).toThrow('Unknown inline type foo');
    });

    it('#toCommonMark (malformed token stream)', () => {
        const fromMarkdownIt = new FromMarkdownIt(rules);
        expect(() => {
            const partialTokens = tokens(inlines).slice(1);
            return fromMarkdownIt.toCommonMark(partialTokens.concat(partialTokens));
        }).toThrow('Malformed token stream: no current node');
    });

    it('should not mutate defaultRules or corrupt other instances with colliding rules', () => {
        const first = new FromMarkdownIt({
            inlines: {
                custom_tag: { tag: 'FirstInline', leaf: true, open: false, close: false },
            },
            blocks: {
                custom_block_open: { tag: 'FirstBlock', leaf: false, open: true, close: false },
                custom_block_close: { tag: 'FirstBlock', leaf: false, open: false, close: true },
            },
        });
        const second = new FromMarkdownIt({
            inlines: {
                custom_tag: { tag: 'SecondInline', leaf: true, open: false, close: false },
            },
            blocks: {
                custom_block_open: { tag: 'SecondBlock', leaf: false, open: true, close: false },
                custom_block_close: { tag: 'SecondBlock', leaf: false, open: false, close: true },
            },
        });
        const plain = new FromMarkdownIt();

        expect(first.rules).not.toBe(second.rules);
        expect(first.rules.inlines).not.toBe(second.rules.inlines);
        expect(first.rules.blocks).not.toBe(second.rules.blocks);
        expect(first.rules.inlines.custom_tag.tag).toBe('FirstInline');
        expect(second.rules.inlines.custom_tag.tag).toBe('SecondInline');
        expect(plain.rules.inlines.custom_tag).toBeUndefined();
        expect(plain.rules.blocks.custom_block_open).toBeUndefined();

        const customToken = [{
            'type': 'custom_tag',
            'tag': '',
            'attrs': null,
            'map': null,
            'nesting': 0,
            'level': 0,
            'children': null,
            'content': '',
            'markup': '',
            'info': '',
            'meta': null,
            'block': false,
            'hidden': false,
        }];
        expect(first.toCommonMark(tokens(customToken)).nodes[0].nodes[0].$class).toBe('FirstInline');
        expect(second.toCommonMark(tokens(customToken)).nodes[0].nodes[0].$class).toBe('SecondInline');
        expect(() => plain.toCommonMark(tokens(customToken))).toThrow('Unknown inline type custom_tag');
    });
});
