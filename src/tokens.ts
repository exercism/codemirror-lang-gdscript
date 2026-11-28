// The indentation, newline and string tokenizers. They are adapted from
// @lezer/python (MIT, Marijn Haverbeke), because GDScript marks its blocks
// with indentation in the same way.

import { ContextTracker, ExternalTokenizer, InputStream } from "@lezer/lr";
import {
  newline as newlineToken,
  eof,
  newlineBracketed,
  blankLineStart,
  afterBlock,
  indent,
  dedent,
  ParamList,
  ArgList,
  ParenthesizedExpression,
  ArrayExpression,
  DictionaryExpression,
  Subscript,
  TypeArgs,
  EnumBody,
  ArrayPattern,
  DictionaryPattern,
  String as StringTerm,
  stringStart,
  stringStartD,
  stringStartL,
  stringStartLD,
  stringStartR,
  stringStartRD,
  stringStartRL,
  stringStartRLD,
  stringContent,
  Escape,
  stringEnd,
  ParenL,
  BraceL,
  BracketL,
} from "./syntax.grammar.terms";

const enum Ch {
  Newline = 10,
  Return = 13,
  Space = 32,
  Tab = 9,
  Hash = 35,
  SingleQuote = 39,
  DoubleQuote = 34,
  Backslash = 92,
  ParenR = 41,
  BracketR = 93,
  BraceR = 125,
  Comma = 44,
}

const bracketed = new Set([
  ParamList,
  ArgList,
  ParenthesizedExpression,
  ArrayExpression,
  DictionaryExpression,
  Subscript,
  TypeArgs,
  EnumBody,
  ArrayPattern,
  DictionaryPattern,
]);

// A closing bracket or a comma can end a lambda's block inside brackets.
function isCloser(ch: number) {
  return ch == Ch.ParenR || ch == Ch.BracketR || ch == Ch.BraceR || ch == Ch.Comma;
}

// True when the block is a lambda's body, or nested in one, inside brackets.
function insideBrackets(context: Context) {
  for (let cx: Context | null = context; cx; cx = cx.parent) if (cx.flags & cx_Bracketed) return true;
  return false;
}

function isLineBreak(ch: number) {
  return ch == Ch.Newline || ch == Ch.Return;
}

// Flags used in Context objects
const cx_Bracketed = 1,
  cx_String = 2,
  cx_DoubleQuote = 4,
  cx_Long = 8,
  cx_Raw = 16;

class Context {
  hash: number;
  constructor(
    readonly parent: Context | null,
    readonly indent: number,
    readonly flags: number,
  ) {
    this.hash =
      (parent ? (parent.hash + parent.hash) << 8 : 0) + indent + (indent << 4) + flags + (flags << 6);
  }
}

// Godot's editor shows a tab as 4 columns. Some solutions mix tabs and spaces,
// and they line up when a tab counts as 4.
const tabWidth = 4;

const topIndent = new Context(null, 0, 0);

function countIndent(space: string) {
  let depth = 0;
  for (let i = 0; i < space.length; i++) depth += space.charCodeAt(i) == Ch.Tab ? tabWidth - (depth % tabWidth) : 1;
  return depth;
}

export const newlines = new ExternalTokenizer(
  (input, stack) => {
    let prev;
    if (input.next < 0) {
      input.acceptToken(eof);
    } else if (stack.context.flags & cx_Bracketed) {
      // Inside brackets, a line break only counts after the `:` of a lambda
      // that has a block for its body.
      if (isLineBreak(input.next))
        input.acceptToken(stack.canShift(newlineToken) ? newlineToken : newlineBracketed, 1);
    } else if (
      ((prev = input.peek(-1)) < 0 || isLineBreak(prev)) &&
      (stack.canShift(blankLineStart) || stack.canShift(afterBlock))
    ) {
      let spaces = 0;
      while (input.next == Ch.Space || input.next == Ch.Tab) {
        input.advance();
        spaces++;
      }
      if (input.next == Ch.Newline || input.next == Ch.Return || input.next == Ch.Hash) {
        if (stack.canShift(blankLineStart)) input.acceptToken(blankLineStart, -spaces);
      } else if (stack.canShift(afterBlock)) {
        // A block ended on the line before, and it closed the statement around it.
        input.acceptToken(afterBlock, -spaces);
      }
    } else if (isLineBreak(input.next)) {
      input.acceptToken(newlineToken, 1);
    } else if (isCloser(input.next) && insideBrackets(stack.context) && stack.canShift(afterBlock)) {
      // In `xs.map(func (x):\n\t\treturn x)`, the bracket ends the lambda's last statement.
      input.acceptToken(afterBlock);
    }
  },
  { contextual: true },
);

export const indentation = new ExternalTokenizer((input, stack) => {
  let context = stack.context as Context;
  // A lambda's block can start inside brackets.
  if (context.flags && !(context.flags == cx_Bracketed && stack.canShift(indent))) return;
  let prev = input.peek(-1);
  if (isCloser(input.next) && insideBrackets(context) && stack.canShift(dedent)) {
    input.acceptToken(dedent);
  } else if (prev == Ch.Newline || prev == Ch.Return) {
    let depth = 0,
      chars = 0;
    for (;;) {
      if (input.next == Ch.Space) depth++;
      else if (input.next == Ch.Tab) depth += tabWidth - (depth % tabWidth);
      else break;
      input.advance();
      chars++;
    }
    if (depth != context.indent && input.next != Ch.Newline && input.next != Ch.Return && input.next != Ch.Hash) {
      if (depth < context.indent) input.acceptToken(dedent, -chars);
      else input.acceptToken(indent);
    }
  }
});

const stringFlags = new Map(
  [
    [stringStart, 0],
    [stringStartD, cx_DoubleQuote],
    [stringStartL, cx_Long],
    [stringStartLD, cx_Long | cx_DoubleQuote],
    [stringStartR, cx_Raw],
    [stringStartRD, cx_Raw | cx_DoubleQuote],
    [stringStartRL, cx_Raw | cx_Long],
    [stringStartRLD, cx_Raw | cx_Long | cx_DoubleQuote],
  ].map(([term, flags]) => [term, flags | cx_String]),
);

export const trackIndent = new ContextTracker<Context>({
  start: topIndent,
  reduce(context, term) {
    if (
      (context.flags & cx_Bracketed && bracketed.has(term)) ||
      (term == StringTerm && context.flags & cx_String)
    )
      return context.parent!;
    return context;
  },
  shift(context, term, stack, input) {
    if (term == indent) return new Context(context, countIndent((input as any).read(input.pos, stack.pos)), 0);
    if (term == dedent) return context.parent!;
    if (term == ParenL || term == BracketL || term == BraceL) return new Context(context, 0, cx_Bracketed);
    if (stringFlags.has(term)) return new Context(context, 0, stringFlags.get(term)! | (context.flags & cx_Bracketed));
    return context;
  },
  hash(context) {
    return context.hash;
  },
});

export const strings = new ExternalTokenizer((input: InputStream, stack) => {
  let { flags } = stack.context as Context;
  let quote = flags & cx_DoubleQuote ? Ch.DoubleQuote : Ch.SingleQuote;
  let long = (flags & cx_Long) > 0;
  let escapes = !(flags & cx_Raw);

  let start = input.pos;
  for (;;) {
    if (input.next < 0) {
      break;
    } else if (escapes && input.next == Ch.Backslash) {
      if (input.pos == start) {
        input.advance();
        // An escape covers one character. Longer escapes such as `é`
        // read their remaining characters as string content.
        if (input.next >= 0) input.advance();
        input.acceptToken(Escape);
        return;
      }
      break;
    } else if (input.next == Ch.Backslash && !escapes && input.peek(1) > -1) {
      // A raw string still can't hold its own quote after a backslash.
      input.advance(2);
    } else if (input.next == quote && (!long || (input.peek(1) == quote && input.peek(2) == quote))) {
      if (input.pos == start) {
        input.acceptToken(stringEnd, long ? 3 : 1);
        return;
      }
      break;
    } else {
      input.advance();
    }
  }
  if (input.pos > start) input.acceptToken(stringContent);
});
