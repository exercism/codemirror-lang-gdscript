// The grammar tests check the tree. These check what the tree is for: that the
// highlighter tags the right nodes, that new lines are indented, and that
// blocks fold.

import { expect, test } from "bun:test";
import { highlightTree, tagHighlighter, tags as t } from "@lezer/highlight";
import { EditorState } from "@codemirror/state";
import { IndentContext, ensureSyntaxTree, foldable, getIndentation, indentUnit } from "@codemirror/language";
import { gdscript, gdscriptLanguage } from "../dist/index.js";

const probe = tagHighlighter([
  { tag: t.controlKeyword, class: "control" },
  { tag: t.definitionKeyword, class: "definition" },
  { tag: t.operatorKeyword, class: "opKeyword" },
  { tag: t.self, class: "self" },
  { tag: t.bool, class: "bool" },
  { tag: t.null, class: "null" },
  { tag: t.number, class: "number" },
  { tag: t.special(t.string), class: "specialString" },
  { tag: t.string, class: "string" },
  { tag: t.lineComment, class: "comment" },
  { tag: t.meta, class: "meta" },
  { tag: t.function(t.definition(t.variableName)), class: "defFunction" },
  { tag: t.definition(t.className), class: "defClass" },
  { tag: t.definition(t.variableName), class: "defVariable" },
  { tag: t.function(t.variableName), class: "call" },
  { tag: t.function(t.propertyName), class: "method" },
  { tag: t.special(t.variableName), class: "node" },
  { tag: t.constant(t.variableName), class: "constant" },
  { tag: t.variableName, class: "variable" },
  { tag: t.propertyName, class: "property" },
  { tag: t.typeName, class: "type" },
  { tag: t.arithmeticOperator, class: "arith" },
  { tag: t.compareOperator, class: "compare" },
  { tag: t.definitionOperator, class: "assign" },
]);

function classes(code: string) {
  const tree = gdscriptLanguage.parser.parse(code);
  const found: { [text: string]: string } = {};
  highlightTree(tree, probe, (from, to, cls) => {
    found[code.slice(from, to)] = cls;
  });
  return found;
}

test("the highlighter tags each kind of token", () => {
  const code = [
    "@export var speed: float = 1.5 # note",
    "class_name Player",
    "func move(delta):",
    "\tif delta > 0 and self.alive:",
    '\t\tprint("go", &"name", $Sprite, null, true, PI)',
    "\t\tposition.move_toward(target, 2)",
  ].join("\n");
  const found = classes(code);
  expect(found["@"]).toBe("meta");
  expect(found["export"]).toBe("meta");
  expect(found["var"]).toBe("definition");
  expect(found["speed"]).toBe("defVariable");
  expect(found["float"]).toBe("type");
  expect(found["="]).toBe("assign");
  expect(found["1.5"]).toBe("number");
  expect(found["# note"]).toBe("comment");
  expect(found["Player"]).toBe("defClass");
  expect(found["func"]).toBe("definition");
  expect(found["move"]).toBe("defFunction");
  expect(found["delta"]).toBe("variable");
  expect(found["if"]).toBe("control");
  expect(found[">"]).toBe("compare");
  expect(found["and"]).toBe("opKeyword");
  expect(found["self"]).toBe("self");
  expect(found["alive"]).toBe("property");
  expect(found["print"]).toBe("call");
  expect(found['"go"']).toBe("string");
  expect(found["&"]).toBe("specialString");
  expect(found["$Sprite"]).toBe("node");
  expect(found["null"]).toBe("null");
  expect(found["true"]).toBe("bool");
  expect(found["PI"]).toBe("constant");
  expect(found["move_toward"]).toBe("method");
});

// This asks for the indentation the way the Enter key does, by simulating a
// line break at the end of the code.
function indentAfter(code: string) {
  const created = EditorState.create({ doc: code, extensions: [gdscript(), indentUnit.of("\t")] });
  ensureSyntaxTree(created, code.length, 5000);
  const state = created.update({}).state;
  return getIndentation(new IndentContext(state, { simulateBreak: code.length }), code.length);
}

test("new lines are indented after a block opens", () => {
  expect(indentAfter("func f():")).toBe(4);
  expect(indentAfter("func f():\n\tif x:")).toBe(8);
  expect(indentAfter("func f():\n\tvar x = 1")).toBe(4);
  expect(indentAfter("func f():\n\tmatch x:")).toBe(8);
  expect(indentAfter("class A:")).toBe(4);
  expect(indentAfter("var x = 1")).toBe(0);
  expect(indentAfter("func f():\n\tif x:\n\t\tpass\n\telse:")).toBe(8);
  expect(indentAfter("var xs = [")).toBe(4);
});

test("functions, classes and blocks fold", () => {
  const code = "class A:\n\tfunc f():\n\t\tif x:\n\t\t\tpass\n\t\treturn 1\n";
  const state = EditorState.create({ doc: code, extensions: [gdscript()] });
  ensureSyntaxTree(state, code.length, 5000);
  const s = state.update({}).state;
  for (const line of [1, 2, 3]) {
    expect(foldable(s, s.doc.line(line).from, s.doc.line(line).to)).not.toBeNull();
  }
});
