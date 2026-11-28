import { parser } from "./syntax.grammar";
import {
  LRLanguage,
  LanguageSupport,
  indentNodeProp,
  delimitedIndent,
  foldNodeProp,
  foldInside,
  TreeIndentContext,
} from "@codemirror/language";
import { styleTags, tags as t } from "@lezer/highlight";
import { SyntaxNode } from "@lezer/common";
import { globalCompletion, localCompletionSource, annotationCompletion, snippets } from "./complete";

export { globalCompletion, localCompletionSource, annotationCompletion, snippets, parser };

// The indentation logic follows @codemirror/lang-python (MIT), because
// GDScript blocks work the same way as Python's.
const blockNodes = new Set(["Body", "MatchBody", "LambdaBody", "PropertyBody"]);

function innerBody(context: TreeIndentContext) {
  let { node, pos } = context;
  let lineIndent = context.lineIndent(pos, -1);
  let found: SyntaxNode | null = null;
  for (;;) {
    let before = node.childBefore(pos);
    if (!before) {
      break;
    } else if (before.name == "Comment") {
      pos = before.from;
    } else if (blockNodes.has(before.name)) {
      if (context.baseIndentFor(before) + context.unit <= lineIndent) found = before;
      node = before;
    } else if (before.name == "MatchClause" || before.type.is("Statement") || before.type.is("Expression")) {
      node = before;
    } else if (/Statement|Declaration|Definition$|Setter|Getter|LambdaExpression/.test(before.name)) {
      node = before;
    } else {
      break;
    }
  }
  return found;
}

function indentBody(context: TreeIndentContext, node: SyntaxNode) {
  let base = context.baseIndentFor(node);
  let line = context.lineAt(context.pos, -1),
    to = line.from + line.text.length;
  // Blank lines that are dedented at the end of a block belong to the level outside it.
  if (
    /^\s*($|#)/.test(line.text) &&
    context.node.to < to + 100 &&
    !/\S/.test(context.state.sliceDoc(to, context.node.to)) &&
    context.lineIndent(context.pos, -1) <= base
  )
    return null;
  // An `else:` or `elif` indented further than this block belongs to an inner block.
  if (/^\s*(else:|elif )/.test(context.textAfter) && context.lineIndent(context.pos, -1) > base) return null;
  return base + context.unit;
}

function blockIndent(context: TreeIndentContext) {
  let body = (/^\s*(#|$)/.test(context.textAfter) && innerBody(context)) || context.node;
  return indentBody(context, body) ?? context.continue();
}

export const gdscriptLanguage = LRLanguage.define({
  name: "gdscript",
  parser: parser.configure({
    props: [
      indentNodeProp.add({
        "Body LambdaBody PropertyBody": blockIndent,
        MatchBody: (context) => indentBody(context, innerBody(context) || context.node) ?? context.continue(),
        IfStatement: (cx) => (/^\s*(else:|elif )/.test(cx.textAfter) ? cx.baseIndent : cx.continue()),
        "ParamList ArgList ParenthesizedExpression": delimitedIndent({ closing: ")" }),
        "DictionaryExpression EnumBody DictionaryPattern": delimitedIndent({ closing: "}" }),
        "ArrayExpression ArrayPattern Subscript TypeArgs": delimitedIndent({ closing: "]" }),
        MemberExpression: (cx) => cx.baseIndent + cx.unit,
        String: () => null,
        Script: (context) => {
          let inner = innerBody(context);
          return (inner && indentBody(context, inner)) ?? context.continue();
        },
      }),
      foldNodeProp.add({
        "ArrayExpression DictionaryExpression EnumBody": foldInside,
        "Body MatchBody LambdaBody PropertyBody": (node, state) => ({
          from: node.from + 1,
          to: node.to - (node.to == state.doc.length ? 0 : 1),
        }),
        String: (node, state) => ({ from: state.doc.lineAt(node.from).to, to: node.to }),
      }),
      styleTags({
        "if elif else for while match break continue pass return when": t.controlKeyword,
        "in not and or is as await": t.operatorKeyword,
        "var const func class class_name extends signal enum static set get": t.definitionKeyword,
        breakpoint: t.keyword,
        "self super": t.self,
        Boolean: t.bool,
        null: t.null,
        Constant: t.constant(t.variableName),
        Number: t.number,
        String: t.string,
        Escape: t.escape,
        "StringName/& NodePath/^": t.special(t.string),
        GetNode: t.special(t.variableName),
        Comment: t.lineComment,
        VariableName: t.variableName,
        VariableDefinition: t.definition(t.variableName),
        "FunctionDefinition/VariableDefinition": t.function(t.definition(t.variableName)),
        "ClassDefinition/VariableDefinition ClassNameStatement/VariableDefinition EnumDefinition/VariableDefinition":
          t.definition(t.className),
        "CallExpression/VariableName": t.function(t.variableName),
        PropertyName: t.propertyName,
        "CallExpression/MemberExpression/PropertyName": t.function(t.propertyName),
        TypeName: t.typeName,
        "Annotation/At AnnotationName": t.meta,
        ArithOp: t.arithmeticOperator,
        BitOp: t.bitwiseOperator,
        LogicOp: t.logicOperator,
        CompareOp: t.compareOperator,
        "AssignOp UpdateOp": t.definitionOperator,
        "( )": t.paren,
        "[ ]": t.squareBracket,
        "{ }": t.brace,
        ".": t.derefOperator,
        ", ;": t.separator,
      }),
    ],
  }),
  languageData: {
    closeBrackets: { brackets: ["(", "[", "{", "'", '"'] },
    commentTokens: { line: "#" },
    indentOnInput: /^\s*([\}\]\)]|else:|elif )$/,
  },
});

export function gdscript() {
  return new LanguageSupport(gdscriptLanguage, [
    gdscriptLanguage.data.of({ autocomplete: localCompletionSource }),
    gdscriptLanguage.data.of({ autocomplete: annotationCompletion }),
    gdscriptLanguage.data.of({ autocomplete: globalCompletion }),
  ]);
}
