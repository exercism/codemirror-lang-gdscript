// These tests put the cursor at the `‸` in each snippet of code and ask every
// completion source the language provides what it would offer there.

import { expect, test } from "bun:test";
import { EditorState } from "@codemirror/state";
import { ensureSyntaxTree } from "@codemirror/language";
import { CompletionContext } from "@codemirror/autocomplete";
import type { CompletionResult, CompletionSource } from "@codemirror/autocomplete";
import { gdscript } from "../dist/index.js";

async function labelsAt(code: string, explicit = false) {
  const pos = code.indexOf("‸");
  const doc = code.slice(0, pos) + code.slice(pos + 1);
  // A new state parses for a short time and then stops, which on a busy machine
  // leaves the tree unfinished. This finishes the parse, and the empty
  // transaction hands the finished tree to the state.
  const created = EditorState.create({ doc, extensions: [gdscript()] });
  ensureSyntaxTree(created, doc.length, 5000);
  const state = created.update({}).state;
  const context = new CompletionContext(state, pos, explicit);
  const sources = state.languageDataAt<CompletionSource>("autocomplete", pos);
  const labels: string[] = [];
  for (const source of sources) {
    const result = (await source(context)) as CompletionResult | null;
    if (result) for (const option of result.options) labels.push(option.label);
  }
  return labels;
}

// An empty word only gets completions when they are asked for (Ctrl-Space).
async function offers(code: string, ...names: string[]) {
  const labels = await labelsAt(code, true);
  for (const name of names) expect(labels).toContain(name);
}

async function withholds(code: string, ...names: string[]) {
  const labels = await labelsAt(code, true);
  for (const name of names) expect(labels).not.toContain(name);
}

test("keywords, snippets, built-in functions and types are offered", async () => {
  await offers("fu‸", "func", "static func");
  await offers("cl‸", "class", "class_name");
  await offers("func f():\n\tma‸", "match", "max");
  await offers("func f():\n\twh‸", "while");
  await offers("func f():\n\tfo‸", "for");
  await offers("si‸", "signal");
  await offers("en‸", "enum");
  await offers("func f():\n\tpr‸", "print", "preload", "printerr");
  await offers("func f():\n\treturn ra‸", "range", "randi");
  await offers("var v = Vec‸", "Vector2", "Vector2i", "Vector3");
  await offers("var a = PI + T‸", "TAU");
});

test("a type annotation offers only types", async () => {
  await offers("var x: Dic‸", "Dictionary");
  await offers("func f() -> Arr‸", "Array");
  await withholds("var x: pr‸", "print", "preload");
});

test("annotations are offered after @", async () => {
  await offers("@‸", "export", "onready", "tool");
  await offers("@export_r‸", "export_range");
  await offers("class X:\n\t@on‸", "onready");
  await withholds("@ex‸", "func", "print");
});

test("names declared at the top of the file are offered everywhere", async () => {
  const code = [
    "const LIMIT = 10",
    "var count := 0",
    "signal died",
    "enum State { IDLE, RUN }",
    "enum { RED, GREEN }",
    "func double(x):",
    "\treturn x * 2",
    "func main():",
    "\treturn ‸",
  ].join("\n");
  await offers(code.replace("‸", "LI‸"), "LIMIT");
  await offers(code.replace("‸", "co‸"), "count");
  await offers(code.replace("‸", "di‸"), "died");
  await offers(code.replace("‸", "St‸"), "State");
  await offers(code.replace("‸", "RE‸"), "RED", "GREEN");
  await offers(code.replace("‸", "dou‸"), "double");
  await withholds(code.replace("‸", "ID‸"), "IDLE");
});

test("functions declared later in the file are offered", async () => {
  await offers("func a():\n\treturn hel‸\n\nfunc helper():\n\tpass", "helper");
});

test("parameters and locals are offered in their own function only", async () => {
  const code = [
    "func area(width, height: int = 1):",
    "\tvar total = width * height",
    "\treturn ‸",
    "",
    "func other():",
    "\treturn ¤",
  ].join("\n");
  await offers(code.replace("¤", "x"), "width", "height", "total");
  const other = code.replace("‸", "x").replace("¤", "‸");
  await withholds(other.replace("‸", "w‸"), "width", "total");
  await offers(other.replace("‸", "a‸"), "area");
});

test("a block's locals stay inside the block", async () => {
  const code = ["func f(xs):", "\tfor x in xs:", "\t\tvar y = x", "\t\tprint(‸)", "\treturn ¤"].join("\n");
  await offers(code.replace("¤", "0"), "x", "y", "xs");
  await withholds(code.replace("‸", "").replace("¤", "‸"), "x", "y");
});

test("lambda parameters are offered inside the lambda only", async () => {
  const code = "func f(xs):\n\tvar ys = xs.map(func(item): return it‸)\n\treturn ¤";
  await offers(code.replace("¤", "0"), "item", "xs", "ys");
  await withholds(code.replace("it‸", "0").replace("¤", "‸"), "item");
});

test("match bindings are offered in their own branch", async () => {
  const code = "func f(v):\n\tmatch v:\n\t\t[var first, ..]:\n\t\t\treturn fi‸\n\t\t_:\n\t\t\treturn ¤";
  await offers(code.replace("¤", "0"), "first");
  await withholds(code.replace("fi‸", "0").replace("¤", "‸"), "first");
});

test("a setter's parameter is offered in the setter", async () => {
  await offers("var hp: int:\n\tset(value):\n\t\thp = va‸", "value", "hp");
});

test("inner class members are offered inside the class and after its name", async () => {
  const code = "class Robot:\n\tvar name\n\tstatic func build():\n\t\treturn na‸\n\nfunc f():\n\treturn ¤";
  await offers(code.replace("¤", "0"), "name", "build", "Robot");
  await offers(code.replace("na‸", "0").replace("¤", "Robot.‸"), "build", "name");
  await withholds(code.replace("na‸", "0").replace("¤", "na‸"), "name");
});

test("enum members are offered after the enum's name", async () => {
  await offers("enum State { IDLE, RUN }\nfunc f():\n\treturn State.‸", "IDLE", "RUN");
  await withholds("enum State { IDLE, RUN }\nfunc f():\n\treturn State.‸", "print", "func");
});

test("class names from the file are offered in type annotations", async () => {
  await offers("class Robot:\n\tpass\nvar r: Ro‸", "Robot");
  await offers("class_name Player\nvar p: Pl‸", "Player");
});

test("nothing is offered inside strings, comments or new names", async () => {
  await withholds('var x = 1\nvar s = "x‸"', "x", "print");
  await withholds("var x = 1\n# x‸", "x", "print");
  await withholds("var count = 1\nvar co‸", "count", "const");
  await withholds("func f(pa‸):\n\tpass", "pass", "print");
});
