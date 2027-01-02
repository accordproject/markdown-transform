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

/**
 * Where a node is in the template text, in the form Concerto uses for the
 * location of a ParseException
 */
export interface Position {
    start: { line: number; column: number };
    end: { line: number; column: number };
}

// Kept outside of the nodes, so that the TemplateMark JSON does not change
const positions = new WeakMap<object, Position>();

export function setPosition(node: any, position?: Position): void {
    if (position) {
        positions.set(node, position);
    }
}

export function getPosition(node: any): Position | undefined {
    return positions.get(node);
}

/**
 * Copy the positions of a TemplateMark JSON tree to the tree the serializer
 * made from it, which has the same shape but new objects
 */
export function copyPositions(from: any, to: any): void {
    if (!from || !to || typeof from !== 'object') { return; }
    setPosition(to, getPosition(from));
    Object.keys(from).forEach((key) => copyPositions(from[key], to[key]));
}
