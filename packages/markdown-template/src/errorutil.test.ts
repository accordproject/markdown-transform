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

import { ModelManager } from '@accordproject/concerto-core';
import { TemplateMarkModel } from '@accordproject/markdown-common';
import { TemplateException } from './templateexception';
import { TemplateMarkTransformer } from './TemplateMarkTransformer';
import { templateMarkTyping, tokensToUntypedTemplateMark } from './templatemarkutil';

const MODEL = `
namespace test@1.0.0
concept Item {
    o String label
}
concept Payment {
    o String amount
    o Item[] items
}
@template
concept TemplateData {
    o String name
    o String nickname optional
    o Payment payment
    o Item[] items
}`;

describe('#errorutil', () => {
    const mkModelManager = () => {
        const modelManager = new ModelManager();
        modelManager.addCTOModel(MODEL);
        return modelManager;
    };
    const errorOf = (run: () => any): TemplateException => {
        try {
            run();
        } catch (error) {
            return error as TemplateException;
        }
        throw new Error('Expected a TemplateException');
    };
    const parse = (content: string) =>
        new TemplateMarkTransformer().fromMarkdownTemplate({ content }, mkModelManager(), 'contract');

    it.each([
        ['a variable', 'Hi\n\nText: {{notAField}} end',
            'Unknown property: notAField', [3, 7], [3, 20]],
        ['a formatted variable', 'Due {{notAField as "D MMM"}}',
            'Unknown property: notAField', [1, 5], [1, 29]],
        ['a #clause', 'Hi\n\n{{#clause notAField}}\ntext\n{{/clause}}',
            'Unknown property: notAField', [3, 1], [3, 22]],
        ['a #ulist', 'Hi\n\n{{#ulist name}}\ntext\n{{/ulist}}',
            'ListBlockDefinition template not on an array property: name', [3, 1], [3, 16]],
        ['an #olist', '{{#olist notAField}}\ntext\n{{/olist}}',
            'Unknown property: notAField', [1, 1], [1, 21]],
        ['an #optional', 'Hi {{#optional name}}{{this}}{{/optional}}',
            'Optional template not on an optional property: name', [1, 4], [1, 22]],
        ['an #if', 'Hi {{#if notAField}}yes{{else}}no{{/if}}',
            'Unknown property: notAField', [1, 4], [1, 21]],
        ['a #with', 'Hi {{#with notAField}}yes{{/with}}',
            'Unknown property: notAField', [1, 4], [1, 23]],
        ['a #join', 'Hi {{#join name}}{{this}}{{/join}}',
            'JoinDefinition template not on an array property: name', [1, 4], [1, 18]],
        ['an else branch', 'Hi {{#optional nickname}}{{this}}{{else}}{{notAField}}{{/optional}}',
            'Unknown property: notAField', [1, 42], [1, 55]],
        ['a list in a clause', '{{#clause payment}}\nPay {{amount}}\n\n{{#ulist items}}\n{{label}} {{amount}}\n{{/ulist}}\n{{/clause}}',
            'Unknown property: amount', [5, 11], [5, 21]],
    ])('should report the position of %s', (_, content, message, [line, column], [endLine, endColumn]) => {
        const error = errorOf(() => parse(content));
        expect(error).toBeInstanceOf(TemplateException);
        expect(error.getShortMessage()).toBe(message);
        expect(error.message).toBe(`${message} File text/grammar.tem.md line ${line} column ${column}`);
        expect(error.getFileLocation()).toEqual({
            start: { line, column },
            end: { line: endLine, column: endColumn },
        });
    });

    it.each([
        ['inside a block', '{{name}}\n\n{{#clause payment}}\n{{name}}\n{{/clause}}\n\n{{name}}', 4],
        ['after a block', '{{#clause payment}}\n{{amount}}\n{{/clause}}\n\n{{amount}}', 5],
    ])('should report the failing occurrence of a name when it is %s', (_, content, line) => {
        expect(errorOf(() => parse(content)).getFileLocation().start).toEqual({ line, column: 1 });
    });

    it('should report -1 for a TemplateMark DOM that was not parsed from a template', () => {
        const tokens = new TemplateMarkTransformer().toTokens({ content: '{{notAField}}' });
        const template = JSON.parse(JSON.stringify(tokensToUntypedTemplateMark(tokens, 'contract')));
        expect(errorOf(() => templateMarkTyping(template, mkModelManager(), 'contract')).getFileLocation()).toEqual({
            start: { line: -1, column: -1 },
            end: { line: -1, column: -1 },
        });
    });

    it('should not add positions to the TemplateMark DOM', () => {
        const tokens = new TemplateMarkTransformer().toTokens({ content: '{{name}}' });
        const variable = {
            $class: `${TemplateMarkModel.NAMESPACE}.VariableDefinition`,
            name: 'name',
        };
        expect(tokensToUntypedTemplateMark(tokens, 'contract').nodes[0].nodes[0].nodes).toStrictEqual([variable]);
        expect(parse('{{name}}').nodes[0].nodes[0].nodes).toStrictEqual([{ ...variable, elementType: 'String' }]);
    });
});
