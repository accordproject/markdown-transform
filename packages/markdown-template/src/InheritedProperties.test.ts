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
import { TemplateMarkTransformer } from './TemplateMarkTransformer';

const MODEL = `namespace test@1.0.0
concept Address { o String city }
concept Item { o String name }
concept Payment { o String amount }
abstract concept Base {
  o Boolean vip
  o String note optional
  o Address address
  o String[] tags
  o Item[] items
  o Payment payment
}
@template
concept Data extends Base {}`;

describe('blocks over inherited properties', () => {
    it.each([
        ['variable', '{{vip}}'],
        ['if', '{{#if vip}}VIP{{/if}}'],
        ['optional', '{{#optional note}}{{this}}{{/optional}}'],
        ['with', '{{#with address}}{{city}}{{/with}}'],
        ['join', '{{#join tags}}{{this}}{{/join}}'],
        ['ulist', '{{#ulist items}}\n- {{name}}\n{{/ulist}}'],
        ['olist', '{{#olist items}}\n1. {{name}}\n{{/olist}}'],
        ['clause', '{{#clause payment}}\n{{amount}}\n{{/clause}}'],
    ])('%s', (_block, content) => {
        const modelManager = new ModelManager();
        modelManager.addCTOModel(MODEL, 'model.cto');
        expect(() => new TemplateMarkTransformer().fromMarkdownTemplate(
            { content }, modelManager, 'contract', { verbose: false })).not.toThrow();
    });
});
