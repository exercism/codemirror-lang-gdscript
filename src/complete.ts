// Completion for GDScript. The scope walk follows @codemirror/lang-python's
// localCompletionSource (MIT).

import {
  Completion,
  CompletionContext,
  CompletionResult,
  CompletionSource,
  completeFromList,
  ifNotIn,
  snippetCompletion as snip,
} from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import { Text } from "@codemirror/state";
import { IterMode, NodeWeakMap, SyntaxNode, SyntaxNodeRef } from "@lezer/common";
import { completeWords } from "./complete-words";

/// Snippets for the constructs people write most often in GDScript.
export const snippets: readonly Completion[] = [
  snip("func ${name}(${params}):\n\t${pass}", { label: "func", detail: "function", type: "keyword" }),
  snip("func ${name}(${params}) -> ${void}:\n\t${pass}", {
    label: "func",
    detail: "with return type",
    type: "keyword",
  }),
  snip("static func ${name}(${params}):\n\t${pass}", {
    label: "static func",
    detail: "function",
    type: "keyword",
  }),
  snip("func(${params}): ${}", { label: "func", detail: "lambda", type: "keyword" }),
  snip("class_name ${Name}\nextends ${RefCounted}\n\n${}", {
    label: "class_name",
    detail: "header with extends",
    type: "keyword",
  }),
  snip("extends ${Node}\n\n${}", { label: "extends", detail: "header", type: "keyword" }),
  snip("class ${Name}:\n\t${pass}", { label: "class", detail: "inner class", type: "keyword" }),
  snip("if ${condition}:\n\t${pass}", { label: "if", detail: "block", type: "keyword" }),
  snip("if ${condition}:\n\t${pass}\nelse:\n\t${pass}", { label: "if", detail: "/ else block", type: "keyword" }),
  snip("if ${condition}:\n\t${pass}\nelif ${condition}:\n\t${pass}\nelse:\n\t${pass}", {
    label: "if",
    detail: "/ elif / else block",
    type: "keyword",
  }),
  snip("elif ${condition}:\n\t${pass}", { label: "elif", detail: "block", type: "keyword" }),
  snip("else:\n\t${pass}", { label: "else", detail: "block", type: "keyword" }),
  snip("for ${item} in ${collection}:\n\t${pass}", { label: "for", detail: "loop", type: "keyword" }),
  snip("for ${i} in range(${n}):\n\t${pass}", { label: "for", detail: "range loop", type: "keyword" }),
  snip("while ${condition}:\n\t${pass}", { label: "while", detail: "loop", type: "keyword" }),
  snip("match ${value}:\n\t${pattern}:\n\t\t${pass}\n\t_:\n\t\t${pass}", {
    label: "match",
    detail: "block",
    type: "keyword",
  }),
  snip("signal ${name}(${params})", { label: "signal", detail: "declaration", type: "keyword" }),
  snip("enum ${Name} { ${FIRST}, ${SECOND} }", { label: "enum", detail: "definition", type: "keyword" }),
  snip("var ${name}: ${int}:\n\tset(value):\n\t\t${name} = value\n\tget:\n\t\treturn ${name}", {
    label: "var",
    detail: "with setter and getter",
    type: "keyword",
  }),
];

const keywords = (
  "if elif else for while match when break continue pass return class class_name extends " +
  "is in as not and or self super signal func static const enum var breakpoint await"
)
  .split(" ")
  .map((label) => ({ label, type: "keyword" }));

const constants = "true false null PI TAU INF NAN".split(" ").map((label) => ({ label, type: "constant" }));

/// The functions in @GlobalScope and @GDScript.
export const builtinFunctions = (
  "abs absf absi acos acosh angle_difference asin asinh atan atan2 atanh bezier_derivative " +
  "bezier_interpolate bytes_to_var bytes_to_var_with_objects ceil ceilf ceili clamp clampf clampi " +
  "cos cosh cubic_interpolate cubic_interpolate_angle cubic_interpolate_angle_in_time " +
  "cubic_interpolate_in_time db_to_linear deg_to_rad ease error_string exp floor floorf floori fmod " +
  "fposmod hash instance_from_id inverse_lerp is_equal_approx is_finite is_inf is_instance_id_valid " +
  "is_instance_valid is_nan is_same is_zero_approx lerp lerp_angle lerpf linear_to_db log max maxf " +
  "maxi min minf mini move_toward nearest_po2 pingpong posmod pow print print_rich print_verbose " +
  "printerr printraw prints printt push_error push_warning rad_to_deg rand_from_seed randf " +
  "randf_range randfn randi randi_range randomize remap rotate_toward round roundf roundi seed sign " +
  "signf signi sin sinh smoothstep snapped snappedf snappedi sqrt step_decimals str str_to_var tan " +
  "tanh type_convert type_string typeof var_to_bytes var_to_bytes_with_objects var_to_str weakref " +
  "wrap wrapf wrapi " +
  "Color8 assert char convert dict_to_inst get_stack inst_to_dict is_instance_of len load ord " +
  "preload print_debug print_stack range type_exists"
).split(" ");

/// The built-in Variant types, and the engine classes that scripts use most.
export const builtinTypes = (
  "bool int float String StringName NodePath Vector2 Vector2i Rect2 Rect2i Vector3 Vector3i " +
  "Transform2D Vector4 Vector4i Plane Quaternion AABB Basis Transform3D Projection Color RID " +
  "Object Callable Signal Dictionary Array PackedByteArray PackedInt32Array PackedInt64Array " +
  "PackedFloat32Array PackedFloat64Array PackedStringArray PackedVector2Array PackedVector3Array " +
  "PackedColorArray PackedVector4Array Variant void " +
  "RefCounted Resource Node Node2D Node3D Control CanvasItem Sprite2D Sprite3D CharacterBody2D " +
  "CharacterBody3D RigidBody2D RigidBody3D Area2D Area3D CollisionShape2D Camera2D Camera3D " +
  "AnimationPlayer Timer Label Button SceneTree PackedScene Tween Input OS Time Engine JSON " +
  "RegEx RegExMatch RandomNumberGenerator FileAccess DirAccess ResourceLoader Expression Marshalls"
).split(" ");

/// The annotations that can follow `@`.
export const annotations = (
  "tool icon static_unload abstract onready export export_category export_color_no_alpha " +
  "export_custom export_dir export_enum export_exp_easing export_file export_file_path " +
  "export_flags export_flags_2d_navigation export_flags_2d_physics export_flags_2d_render " +
  "export_flags_3d_navigation export_flags_3d_physics export_flags_3d_render " +
  "export_flags_avoidance export_global_dir export_global_file export_group export_multiline " +
  "export_node_path export_placeholder export_range export_storage export_subgroup " +
  "export_tool_button rpc warning_ignore warning_ignore_restore warning_ignore_start"
).split(" ");

const typeCompletions = builtinTypes.map((label) => ({ label, type: "type" }));

const globals: Completion[] = [
  ...snippets,
  ...keywords,
  ...constants,
  ...builtinFunctions.map((label) => ({ label, type: "function" })),
  ...typeCompletions,
];

// Nothing is offered inside these nodes. A VariableDefinition is a new name,
// and the sources below handle annotations and members.
const dontComplete = [
  "String",
  "StringName",
  "NodePath",
  "GetNode",
  "Comment",
  "VariableDefinition",
  "PropertyName",
  "AnnotationName",
  "At",
];

const Identifier = /^[\w\xa1-￿][\w\d\xa1-￿]*$/;

function afterDot(context: CompletionContext) {
  const word = context.matchBefore(/\w*/);
  const from = word ? word.from : context.pos;
  return from > 0 && context.state.sliceDoc(from - 1, from) == ".";
}

function inType(context: CompletionContext) {
  return syntaxTree(context.state).resolveInner(context.pos, -1).name == "TypeName";
}

const allGlobals = completeWords(globals);
const typesOnly = completeFromList(typeCompletions);

/// Keywords, snippets, constants, built-in functions and types. In a type
/// annotation, it offers only types.
export const globalCompletion: CompletionSource = ifNotIn(dontComplete, (context) => {
  if (afterDot(context) || context.matchBefore(/@\w*$/)) return null;
  return inType(context) ? typesOnly(context) : allGlobals(context);
});

/// Offers the annotations after `@`.
export const annotationCompletion: CompletionSource = (context) => {
  const match = context.matchBefore(/@\w*$/);
  if (!match) return null;
  const inner = syntaxTree(context.state).resolveInner(context.pos, -1);
  if (inner.name == "String" || inner.name == "Comment") return null;
  return {
    from: match.from + 1,
    options: annotations.map((label) => ({ label, type: "keyword", detail: "annotation" })),
    validFor: /^\w*$/,
  };
};

// ── Names declared in the file ────────────────────────────────────────────────

const cache = new NodeWeakMap<readonly Completion[]>();

const ScopeNodes = new Set([
  "Script",
  "Body",
  "FunctionDefinition",
  "ClassDefinition",
  "LambdaExpression",
  "LambdaBody",
  "ForStatement",
  "MatchClause",
  "Setter",
]);

type Define = (node: SyntaxNode, type: string, detail?: string) => void;

// Each gatherer returns true when the walk should not look inside the node.
type Gather = (node: SyntaxNodeRef, def: Define, outer: boolean) => boolean | void;

function defName(type: string, detail?: string): Gather {
  return (node, def, outer) => {
    if (outer) return false;
    const id = node.node.getChild("VariableDefinition");
    if (id) def(id, type, detail);
    return true;
  };
}

const gatherCompletions: { [name: string]: Gather } = {
  FunctionDefinition: defName("function"),
  ClassDefinition: defName("class"),
  ClassNameStatement: defName("class"),
  VariableDeclaration: defName("variable"),
  ConstantDeclaration: defName("constant"),
  SignalStatement: defName("variable", "signal"),
  EnumDefinition(node, def) {
    const id = node.node.getChild("VariableDefinition");
    if (id) {
      def(id, "enum");
    } else {
      // The members of an enum with no name are constants in the class.
      for (const member of node.node.getChild("EnumBody")?.getChildren("EnumMember") ?? []) {
        const name = member.getChild("VariableDefinition");
        if (name) def(name, "constant");
      }
    }
    return true;
  },
  ForStatement(node, def, outer) {
    if (!outer) return false;
    const id = node.node.getChild("VariableDefinition");
    if (id) def(id, "variable");
  },
  ParamList(node, def) {
    for (const id of node.node.getChildren("VariableDefinition")) def(id, "variable");
    return true;
  },
  BindingPattern: defName("variable"),
};

function getScope(doc: Text, node: SyntaxNode): readonly Completion[] {
  const cached = cache.get(node);
  if (cached) return cached;
  const completions: Completion[] = [];
  let top = true;
  const def: Define = (node, type, detail) => {
    const label = doc.sliceString(node.from, node.to);
    if (label) completions.push(detail ? { label, type, detail } : { label, type });
  };
  node.cursor(IterMode.IncludeAnonymous).iterate((node) => {
    if (node.name) {
      const gather = gatherCompletions[node.name];
      if ((gather && gather(node, def, top)) || (!top && ScopeNodes.has(node.name))) return false;
      top = false;
    } else if (node.to - node.from > 8192) {
      // Big anonymous nodes get their own cache entry.
      for (const c of getScope(doc, node.node)) completions.push(c);
      return false;
    }
  });
  cache.set(node, completions);
  return completions;
}

/// Offers the names declared in the file that are in scope at the cursor:
/// functions, classes, variables, constants, signals, enums, parameters,
/// loop variables and match bindings. After `Name.`, it offers the members of
/// an enum or inner class called `Name`.
export function localCompletionSource(context: CompletionContext): CompletionResult | null {
  const inner = syntaxTree(context.state).resolveInner(context.pos, -1);
  if (afterDot(context)) return inner.name == "Comment" || inner.name == "String" ? null : memberCompletion(context);
  if (dontComplete.indexOf(inner.name) > -1 || context.matchBefore(/@\w*$/)) return null;
  const isWord =
    inner.name == "VariableName" ||
    inner.name == "TypeName" ||
    (inner.to - inner.from < 20 && Identifier.test(context.state.sliceDoc(inner.from, inner.to)));
  if (!isWord && !context.explicit) return null;
  let options: Completion[] = [];
  for (let pos: SyntaxNode | null = inner; pos; pos = pos.parent) {
    if (ScopeNodes.has(pos.name)) options = options.concat(getScope(context.state.doc, pos));
  }
  if (inner.name == "TypeName") options = options.filter((o) => o.type == "class" || o.type == "enum");
  const seen = new Set<string>();
  options = options.filter((o) => !seen.has(o.label) && seen.add(o.label));
  return { options, from: isWord ? inner.from : context.pos, validFor: Identifier };
}

function memberCompletion(context: CompletionContext): CompletionResult | null {
  const match = context.matchBefore(/[\w\xa1-￿]+\.\w*$/);
  if (!match) return null;
  const owner = /^[\w\xa1-￿]+/.exec(match.text)![0];
  const doc = context.state.doc;
  const options: Completion[] = [];
  syntaxTree(context.state).iterate({
    enter(node) {
      if (node.name != "EnumDefinition" && node.name != "ClassDefinition") return;
      const id = node.node.getChild("VariableDefinition");
      if (!id || doc.sliceString(id.from, id.to) != owner) return;
      if (node.name == "EnumDefinition") {
        for (const member of node.node.getChild("EnumBody")?.getChildren("EnumMember") ?? []) {
          const name = member.getChild("VariableDefinition");
          if (name) options.push({ label: doc.sliceString(name.from, name.to), type: "constant" });
        }
      } else {
        const body = node.node.getChild("Body");
        if (body) options.push(...getScope(doc, body));
      }
      return false;
    },
  });
  if (!options.length) return null;
  return { options, from: match.from + owner.length + 1, validFor: /^\w*$/ };
}
