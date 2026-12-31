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

interface Point {
    line: number;
    column: number;
}

/**
 * Where a tag is in the source. Lines and columns start at 1, and the end is
 * the column after the last character, as in Concerto file locations.
 */
export interface Position {
    start: Point;
    end: Point;
}

const inlineOffsets = new WeakMap<object, { start: number; end: number }>();

/**
 * Record where an inline tag is in the text of its block. The inline rule only
 * sees that text, so template_position later maps the offsets to the source.
 */
export function setInlineOffsets(token: any, start: number, end: number): void {
    inlineOffsets.set(token, { start, end });
}

/**
 * Set the position of a token. It is not enumerable, so that the serialized
 * token stream does not change, and it can be set again, because a parser that
 * uses the plugin twice also runs template_position twice.
 */
function setPosition(token: any, position: Position): void {
    Object.defineProperty(token, 'position', { value: position, configurable: true });
}

/**
 * Set the position of a block token from the offsets of its opening tag in the source
 */
export function setBlockPosition(token: any, src: string, startLine: number, start: number, end: number): void {
    const point = (offset: number): Point => ({
        line: startLine + src.slice(start, offset).split('\n').length,
        column: offset - src.lastIndexOf('\n', offset - 1),
    });
    setPosition(token, { start: point(start), end: point(end) });
}

/**
 * Core rule that sets the position of the inline tags.
 *
 * The text of a block is its source lines without quote markers, list markers
 * and indentation, so each line of the text is found within its source line.
 */
export function template_position(state: any): void {
    const lines: string[] = state.src.split('\n');
    let map: [number, number] = [0, lines.length];
    let from = 0;

    for (const block of state.tokens) {
        if (block.map) {
            map = block.map;
            from = 0;
        }
        if (block.type !== 'inline') { continue; }

        // Table cells have no map: they follow each other on the line of their
        // row, and markdown-it has unescaped the pipes in their text
        const isCell = !block.map;
        const toSource = (text: string): string => isCell ? text.replace(/\|/g, '\\|') : text;

        const text = toSource(block.content).split('\n');
        // The indentation can differ from the source, where it may use tabs
        const indents = text.map((line) => line.length - line.trimStart().length);
        let first = map[0];
        let starts: number[] = [];
        for (; first < map[1]; first++) {
            starts = text.map((line, i) => (lines[first + i] ?? '').indexOf(line.slice(indents[i]), i === 0 ? from : 0));
            if (!starts.includes(-1)) { break; }
        }
        const found = first < map[1];
        if (found && isCell) {
            from = starts[0] + text[0].length;
        }

        // Tags are in order, so each search continues from the line of the last one
        let i = 0;
        let lineStart = 0;
        const point = (offset: number): Point => {
            const index = toSource(block.content.slice(0, offset)).length;
            while (index > lineStart + text[i].length) {
                lineStart += text[i].length + 1;
                i++;
            }
            return { line: first + i + 1, column: starts[i] + index - lineStart - indents[i] + 1 };
        };
        const wholeBlock: Position = {
            start: { line: map[0] + 1, column: 1 },
            end: { line: map[1], column: (lines[map[1] - 1] ?? '').length + 1 },
        };
        const setPositions = (tokens: any[], exact: boolean): void => {
            for (const token of tokens) {
                const offsets = inlineOffsets.get(token);
                if (offsets) {
                    setPosition(token, exact ? { start: point(offsets.start), end: point(offsets.end) } : wholeBlock);
                }
                // The alt text of an image is parsed on its own, so its offsets are not in this text
                if (token.children) { setPositions(token.children, false); }
            }
        };
        setPositions(block.children, found);
    }
}
