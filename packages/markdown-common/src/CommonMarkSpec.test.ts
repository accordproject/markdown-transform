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

interface SpecExample {
    markdown: string;
    html: string;
    section: string;
    number: number;
}

/**
 * Extracts all the test md snippets from a commonmark spec file
 */
function extractSpecTests(testfile: string): SpecExample[] {
    const data = fs.readFileSync(testfile, 'utf8');
    const examples: SpecExample[] = [];
    let current_section = '';
    let example_number = 0;
    const tests = data
        .replace(/\r\n?/g, '\n')
        .replace(/^<!-- END TESTS -->(.|[\n])*/m, '');

    tests.replace(/^`{32} example\n([\s\S]*?)^\.\n([\s\S]*?)^`{32}$|^#{1,6} *(.*)$/gm,
        function (_, markdownSubmatch, htmlSubmatch, sectionSubmatch) {
            if (sectionSubmatch) {
                current_section = sectionSubmatch;
            } else {
                example_number++;
                examples.push({
                    markdown: markdownSubmatch,
                    html: htmlSubmatch,
                    section: current_section,
                    number: example_number,
                });
            }
            return '';
        });
    return examples;
}

/**
 * Get the name and contents of all markdown snippets
 * used in a commonmark spec file
 */
function getMarkdownSpecFiles(): [string, string, number][] {
    const result: [string, string, number][] = [];
    const specExamples = extractSpecTests(__dirname + '/../test/data/spec.txt');
    specExamples.forEach(function (example) {
        result.push([`${example.section}-${example.number}`, example.markdown, example.number]);
    });

    return result;
}

/**
 * Spec examples that don't roundtrip yet (Markdown -> AST -> Markdown gives a
 * different AST), grouped by cause. See issue #2.
 */
const KNOWN_ROUNDTRIP_FAILURES = new Set([
    31, 46, 270, // headings and thematic breaks inside other blocks
    79, 241, 266, 267, 271, 272, // list markers, start numbers and indentation
    143, 209, 210, 212, 222, // block quotes
    116, 120, 152, 153, // code blocks and indented HTML blocks
    169, 187, 483, 484, 489, 494, 495, 496, 563, // link destinations and definitions
    171, 502, 505, // link titles
    303, 329, 330, 331, 339, // code spans
    311, 325, 326, // entity references
    460, 462, // nested emphasis
    589, // escaped ! before a link
]);

describe('markdown-spec', () => {
    getMarkdownSpecFiles().forEach(([file, markdownText, number]) => {
        it(`converts ${file} to concerto JSON`, () => {
            const json = commonMark.fromMarkdown(markdownText);
            expect(json).toMatchSnapshot();
        });

        const roundtrip = KNOWN_ROUNDTRIP_FAILURES.has(number) ? it.skip : it;
        roundtrip(`roundtrips ${file}`, () => {
            expect(markdownText).toMarkdownRoundtrip();
        });
    });
});
