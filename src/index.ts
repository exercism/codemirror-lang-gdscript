import { parser } from "./syntax.grammar";
import { LRLanguage, LanguageSupport } from "@codemirror/language";
import { styleTags, tags as t } from "@lezer/highlight";

export const gdscriptLanguage = LRLanguage.define({
  name: "gdscript",
  parser: parser.configure({
    props: [
      styleTags({
        LineComment: t.lineComment,
        IntegerLiteral: t.number,
        FloatingLiteral: t.float,
        BooleanLiteral: t.bool,
      }),
    ],
  }),
  languageData: {
    commentTokens: { line: "//" },
  },
});

export function gdscript() {
  return new LanguageSupport(gdscriptLanguage);
}
