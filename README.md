# GDScript language support for CodeMirror

![NPM Version](https://img.shields.io/npm/v/@exercism/codemirror-lang-gdscript)

This package gives the CodeMirror 6 editor a Lezer grammar for GDScript 2, the language of Godot 4, with highlighting, indentation, folding and autocompletion.
Exercism uses it in the in-browser editor for the GDScript track.

⚠️ Keep the versions of these dependencies as they are, so that the package works on the Exercism website:

```json
"@codemirror/language": "^6.10.1",
"@lezer/highlight": "^1.2.0",
"@lezer/lr": "^1.4.0"
```

## Install

- NPM: `npm install @exercism/codemirror-lang-gdscript`
- Yarn: `yarn add @exercism/codemirror-lang-gdscript`
- Bun: `bun add @exercism/codemirror-lang-gdscript`

## Usage

```js
import { EditorView, basicSetup } from "codemirror";
import { gdscript } from "@exercism/codemirror-lang-gdscript";

new EditorView({
  extensions: [basicSetup, gdscript()],
  parent: document.body,
});
```

Godot indents with tabs. To match it, add `indentUnit.of("\t")` from `@codemirror/language` to the editor's extensions.

## What it does

- It reads GDScript 2: annotations, typed variables and parameters, `:=`, typed arrays and dictionaries, properties with `set` and `get`, signals, enums, inner classes, static functions, lambdas (including block lambdas inside a call), `match` with array, dictionary and binding patterns and `when` guards, `await`, node paths such as `$Sprite` and `%Unique`, and `&"name"`, `^"path"` and `r"raw"` strings.
- It highlights keywords, strings, numbers, comments, annotations, definitions, function and method calls, types, node paths and operators.
- It indents a new line after a block opens, and folds functions, classes, blocks, arrays, dictionaries and enums.
- Its autocompletion offers:
  - keywords, and snippets for a function, a static function, a lambda, a `class_name` and `extends` header, an inner class, `if` with `elif` and `else`, `for`, `while`, `match`, `signal`, `enum` and a property with a setter and getter.
  - the functions in `@GlobalScope` and `@GDScript`, such as `print`, `range` and `clamp`, the constants `PI`, `TAU`, `INF` and `NAN`, and the built-in types and common engine classes, such as `Vector2`, `Array`, `Dictionary`, `String` and `Node2D`.
  - only types in a type annotation, such as after `var x:` or `->`.
  - the annotations after `@`, such as `@export`, `@export_range` and `@onready`.
  - the names declared in the file that are in scope at the cursor: functions, classes, variables, constants, signals, enums, parameters, loop variables and match bindings.
  - the members of an enum or inner class from the file after its name and a dot, as in `State.IDLE`.

## How the grammar reads indentation

GDScript marks its blocks with indentation, as Python does.
The tokenizers in `src/tokens.ts` are adapted from [@lezer/python](https://github.com/lezer-parser/python).
They add tokens for a line break, a deeper indent and a shallower indent, and ignore line breaks inside brackets.

GDScript has two things that Python doesn't:

- A lambda can have a block for its body, even inside a call's brackets. A line break after the lambda's `:` starts the block, and a shallower line, a closing bracket or a comma ends it.
- A statement can end with a block, such as `var f = func():` followed by the lambda's lines, or a property with its `set` and `get` blocks. In both cases the tokenizer ends the statement at the start of the next line.

A tab counts as four columns, as in Godot's editor, so files that mix tabs and spaces still line up.

## Prerequisites

- [Bun](https://bun.sh/)

## Setup

Run `bun install` to install all dependencies.

## Developing

To help with development, run `bun run dev`.
This starts a [Vite](https://vite.dev/) dev server (usually at http://localhost:5173/) that renders `index.html` with some sample GDScript.

The grammar is in `src/syntax.grammar`, the external tokenizers are in `src/tokens.ts`, and the completion is in `src/complete.ts`.

## Building

Run `bun run prepare` to build the package into `dist/`.
It runs Rollup under Bun's runtime, because one of the Rollup plugins doesn't load in recent versions of Node.

## Testing

Run `bun run test`. It builds the package and then runs the tests in `test/`.

- `test/cases/*.txt` hold the grammar tests, in [Lezer's test format](https://lezer.codemirror.net/docs/guide/#running-the-grammar).
- `test/completion.test.ts` checks what the completion offers at a given position.
- `test/editor.test.ts` checks highlighting, indentation and folding.

## Credits

The tokenizers are adapted from [@lezer/python](https://github.com/lezer-parser/python), and the indentation and the scope walk for completion from [@codemirror/lang-python](https://github.com/codemirror/lang-python). Both are by Marijn Haverbeke and released under the MIT licence.

## Resources

- [CodeMirror](https://codemirror.net/docs/)
- [Lezer](https://lezer.codemirror.net/docs/guide/)
- [GDScript reference](https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_basics.html)

## Publishing

To publish a new version, set `version` in `package.json` and commit it.
Then push a tag made of `v` followed by that version, for example `v1.0.0`.
The tag starts the Publish workflow, which builds and tests the package and publishes it to npm.
If the tag differs from `version`, the workflow stops before it publishes.
