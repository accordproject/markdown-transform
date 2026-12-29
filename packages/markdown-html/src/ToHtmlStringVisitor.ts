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
 * Returns the display value for a variable node.
 * For relationship types (identifiedBy is set), strips the resource URI scheme
 * (resource:namespace#identifier) and returns just the identifier.
 */
function renderVariableValue(thing: any): string {
    if (thing.identifiedBy && typeof thing.value === 'string') {
        const unquoted = thing.value.replace(/^"(.*)"$/s, '$1');
        if (unquoted.startsWith('resource:') && unquoted.includes('#')) {
            return unquoted.split('#').pop();
        }
    }
    return thing.value;
}

/**
 * Returns the plain text of a list of inline nodes, as it appears in the rendered HTML.
 */
function plainText(nodes: any[] | undefined): string {
    if (!nodes) {
        return '';
    }
    return nodes.map((node: any) => {
        switch (node.getType ? node.getType() : node.$class.split('.').pop()) {
            case 'Text':
            case 'Code':
            case 'HtmlInline':
                return node.text;
            case 'Variable':
            case 'FormattedVariable':
            case 'EnumVariable':
                return renderVariableValue(node);
            case 'Formula':
                return node.value === undefined || node.value === null ? '' : String(node.value);
            case 'Softbreak':
                return '\n';
            case 'Linebreak':
                return '';
            default:
                return plainText(node.nodes);
        }
    }).join('');
}

/**
 * Converts a commonmark model instance to an html string.
 */
export class ToHtmlStringVisitor {
    options: any;

    constructor(options?: any) {
        this.options = options;
    }

    static visitChildren(visitor: ToHtmlStringVisitor, thing: any, parameters?: any): string {
        if (!parameters) {
            parameters = { result: '', first: false, indent: 0 };
        }
        if (thing.nodes) {
            thing.nodes.forEach((node: any) => {
                node.accept(visitor, parameters);
            });
        }
        return parameters.result;
    }

    visit(thing: any, parameters: any): void {
        switch (thing.getType()) {
            case 'Clause': {
                let attributes = `class="clause" name="${thing.name}"`;
                if (thing.elementType) { attributes += ` elementType="${thing.elementType}"`; }
                if (thing.src) { attributes += ` src="${thing.src}"`; }
                parameters.result += `<div ${attributes}>\n${ToHtmlStringVisitor.visitChildren(this, thing)}</div>\n`;
                break;
            }
            case 'Variable': {
                let attributes = `class="variable" name="${thing.name}"`;
                if (thing.elementType) { attributes += ` elementType="${thing.elementType}"`; }
                if (thing.identifiedBy) { attributes += ` identifiedBy="${thing.identifiedBy}"`; }
                parameters.result += `<span ${attributes}>${renderVariableValue(thing)}</span>`;
                break;
            }
            case 'FormattedVariable': {
                let attributes = `class="variable" name="${thing.name}" format="${thing.format}"`;
                if (thing.elementType) { attributes += ` elementType="${thing.elementType}"`; }
                if (thing.identifiedBy) { attributes += ` identifiedBy="${thing.identifiedBy}"`; }
                parameters.result += `<span ${attributes}>${renderVariableValue(thing)}</span>`;
                break;
            }
            case 'EnumVariable': {
                const enumValues = encodeURIComponent(JSON.stringify(thing.enumValues));
                let attributes = `class="variable" name="${thing.name}" enumValues="${enumValues}"`;
                if (thing.elementType) { attributes += ` elementType="${thing.elementType}"`; }
                if (thing.identifiedBy) { attributes += ` identifiedBy="${thing.identifiedBy}"`; }
                parameters.result += `<span ${attributes}>${renderVariableValue(thing)}</span>`;
                break;
            }
            case 'Conditional':
                parameters.result += `<span class="conditional" name="${thing.name}" whenTrue="${thing.whenTrue[0] ? thing.whenTrue[0].text : ''}" whenFalse="${thing.whenFalse[0] ? thing.whenFalse[0].text : ''}">${thing.nodes[0] ? thing.nodes[0].text : ''}</span>`;
                break;
            case 'Optional':
                parameters.result += `<span class="optional" name="${thing.name}" whenSome="${thing.whenSome[0] ? thing.whenSome[0].text : ''}" whenNone="${thing.whenNone[0] ? thing.whenNone[0].text : ''}">${thing.nodes[0] ? thing.nodes[0].text : ''}</span>`;
                break;
            case 'Formula': {
                let attributes = `class="formula" name="${thing.name}"`;
                if (thing.code) { attributes += ` code="${encodeURIComponent(thing.code)}"`; }
                if (thing.dependencies) { attributes += ` dependencies="${encodeURIComponent(JSON.stringify(thing.dependencies))}"`; }
                parameters.result += `<span ${attributes}>${thing.value}</span>`;
                break;
            }
            case 'CodeBlock': {
                const info = thing.info;
                if (info) {
                    parameters.result += `<pre class="code_block"><code data-ciceromark="${encodeURIComponent(thing.info)}">${thing.text}</pre></code>\n`;
                } else {
                    parameters.result += `<pre class="code_block"><code>${thing.text}</pre></code>\n`;
                }
                break;
            }
            case 'Code':
                parameters.result += `<code>${thing.text}</code>`;
                break;
            case 'HtmlInline':
                parameters.result += `<span class="html_inline">${thing.text}</span>`;
                break;
            case 'Emph':
                parameters.result += `<em>${ToHtmlStringVisitor.visitChildren(this, thing)}</em>`;
                break;
            case 'Strong':
                parameters.result += `<strong>${ToHtmlStringVisitor.visitChildren(this, thing)}</strong>`;
                break;
            case 'BlockQuote':
                parameters.result += `<blockquote>${ToHtmlStringVisitor.visitChildren(this, thing)}</blockquote>\n`;
                break;
            case 'Heading': {
                const level = parseInt(thing.level);
                parameters.result += `<h${level}>${ToHtmlStringVisitor.visitChildren(this, thing)}</h${level}>\n`;
                break;
            }
            case 'ThematicBreak':
                parameters.result += '\n<hr>\n';
                break;
            case 'Linebreak':
                parameters.result += '<br>';
                break;
            case 'Softbreak':
                parameters.result += '\n';
                break;
            case 'Link':
                parameters.result += `<a href="${thing.destination}" title=${thing.title}>${ToHtmlStringVisitor.visitChildren(this, thing)}</a>`;
                break;
            case 'Image':
                parameters.result += `<img src="${thing.destination}" alt="${plainText(thing.nodes)}" title="${thing.title}"/>`;
                break;
            case 'Paragraph':
                parameters.result += `<p>${ToHtmlStringVisitor.visitChildren(this, thing)}</p>\n`;
                break;
            case 'HtmlBlock':
                parameters.result += `<pre class="html_block"><code>${thing.text}</pre></code>\n`;
                break;
            case 'Text':
                parameters.result += `${thing.text}`;
                break;
            case 'List': {
                parameters.result += '\n';
                const { delimiter, start, tight } = thing;
                if (thing.type === 'ordered') {
                    parameters.result += `<ol delimiter=${delimiter} start=${start} tight=${tight}>`;
                } else {
                    parameters.result += `<ul tight=${tight}>`;
                }

                thing.nodes.forEach((item: any) => {
                    parameters.result += `\n<li>${ToHtmlStringVisitor.visitChildren(this, item)}</li>`;
                });

                if (thing.type === 'ordered') {
                    parameters.result += '</ol>';
                } else {
                    parameters.result += '</ul>';
                }
                break;
            }
            case 'Item':
                parameters.result += `<li>${ToHtmlStringVisitor.visitChildren(this, thing)}</li>\n`;
                break;
            case 'Table':
                parameters.result += '\n';
                parameters.result += `<table>${ToHtmlStringVisitor.visitChildren(this, thing)}\n</table>\n`;
                break;
            case 'TableHead':
                parameters.result += `\n<thead>${ToHtmlStringVisitor.visitChildren(this, thing)}\n</thead>`;
                break;
            case 'TableBody':
                parameters.result += `\n<tbody>${ToHtmlStringVisitor.visitChildren(this, thing)}\n</tbody>`;
                break;
            case 'TableRow':
                parameters.result += `\n<tr>\n${ToHtmlStringVisitor.visitChildren(this, thing)}</tr>`;
                break;
            case 'TableCell':
                parameters.result += `<td>${ToHtmlStringVisitor.visitChildren(this, thing)}</td>\n`;
                break;
            case 'HeaderCell':
                parameters.result += `<th>${ToHtmlStringVisitor.visitChildren(this, thing)}</th>\n`;
                break;
            case 'Document':
                parameters.result += `<html>\n<head><meta charset="UTF-8"></head>\n<body>\n<div class="document">\n${ToHtmlStringVisitor.visitChildren(this, thing)}</div>\n</body>\n</html>`;
                break;
            default:
                throw new Error(`Unhandled type ${thing.getType()}`);
        }
        parameters.first = false;
    }
}

export default ToHtmlStringVisitor;
