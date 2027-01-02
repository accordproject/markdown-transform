# TemplateMark Transformer

Parses markdown templates (TemplateMark) into a typed DOM that captures clause/contract structure, variable references, conditionals, optionals, list iteration, joins, and embedded TypeScript formulas.

TemplateMark extends the CommonMark DOM with:

- `ClauseDefinition`, `ContractDefinition`
- `VariableDefinition`, `FormattedVariableDefinition`, `EnumVariableDefinition`
- `ConditionalDefinition`, `OptionalDefinition`
- `WithDefinition`, `JoinDefinition`, `ListBlockDefinition`
- `FormulaDefinition`

Schema: [`templatemark@0.5.0`](https://models.accordproject.org/markdown/templatemark@0.5.0.html).

## Installation

```
npm install @accordproject/markdown-template
```

Peer dependencies: `@accordproject/concerto-core@^5.0.0` and `@accordproject/concerto-cto@^5.0.0`.

## Usage

A template needs a Concerto model that defines the shape of the data being templated. The model must declare exactly one concept decorated with `@template`.

```ts
import { TemplateMarkTransformer } from '@accordproject/markdown-template';
import { ModelManager } from '@accordproject/concerto-core';

const model = `
namespace org.example@1.0.0
@template
concept Greeting {
    o String name
}`;

const modelManager = new ModelManager();
modelManager.addCTOModel(model);

const transformer = new TemplateMarkTransformer();
const templateMark = transformer.fromMarkdownTemplate(
    { content: 'Hello {{name}}.' },
    modelManager,
    'clause'
);
```

The returned `templateMark` is a JSON document conforming to the TemplateMark schema. Pass `'contract'` instead of `'clause'` if the template is a contract.

In CommonJS:

```js
const { TemplateMarkTransformer } = require('@accordproject/markdown-template');
```

### Errors

If the template does not match the model, for example because it uses a property that the model does not have, `fromMarkdownTemplate` throws a `TemplateException`. `getFileLocation()` returns the position of the tag in the template, with lines and columns that start at 1:

```ts
try {
    transformer.fromMarkdownTemplate({ content: 'Hello {{nme}}.' }, modelManager, 'clause');
} catch (error) {
    error.getShortMessage(); // 'Unknown property: nme'
    error.getFileLocation(); // { start: { line: 1, column: 7 }, end: { line: 1, column: 14 } }
}
```

The line and column are `-1` for a TemplateMark DOM that was not parsed from a template, such as one loaded from JSON.

## What this package exports

- `TemplateMarkTransformer` — markdown_template ↔ TemplateMark DOM
- `templatemarkutil` — lower-level helpers for tokenization and typing
- `datetimeutil`, `util` — date/time and hashing utilities
- `TemplateException` — error type thrown for invalid templates
- `normalizeNLs` — normalize line endings

## License <a name="license"></a>
Accord Project source code files are made available under the Apache License, Version 2.0 (Apache-2.0), located in the LICENSE file. Accord Project documentation files are made available under the Creative Commons Attribution 4.0 International License (CC-BY-4.0), available at http://creativecommons.org/licenses/by/4.0/.
