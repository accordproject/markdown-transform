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

import { TemplateException } from './templateexception';
import { getPosition } from './position';

/**
 * Throw a template exception for the element
 */
export function _throwTemplateExceptionForElement(message: string, element: any): never {
    const fileName = 'text/grammar.tem.md';
    const fileLocation = getPosition(element) ?? {
        start: { line: -1, column: -1 },
        end: { line: -1, column: -1 },
    };

    throw new TemplateException(message, fileLocation, fileName, undefined, 'markdown-template');
}
