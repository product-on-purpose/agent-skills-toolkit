// what-it-is:   a small JSON Schema validator for the tests of the published report schemas
// what-it-does: checks a value against a schema document, or against one named definition of it, and returns a list of
//               error texts, empty when the value is valid
// why:          this project has no test dependency. It knows only the keywords those schemas use, and it throws on any
//               other one, because a keyword that is skipped in silence is a rule nobody checks
// used-by:      tests/unit/report-v1-schema.test.mjs and tests/unit/report-v2-schema.test.mjs

// These say nothing about whether a value is valid. `additionalProperties` is only ever true in these schemas, and
// `format` is an annotation in draft-07.
const IGNORED = new Set(["$schema", "$id", "title", "description", "definitions", "format"]);
const KNOWN = new Set(["$ref", "allOf", "oneOf", "if", "then", "const", "enum", "type", "minimum", "maxItems", "pattern", "contains", "properties", "required", "items", "additionalProperties"]);

const typeOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "number" && Number.isInteger(v) ? "integer" : typeof v);

/** The errors of `data` against `definitions/<definition>` of `document`, or against the whole document. */
export function validate(document, data, definition) {
  const definitionOf = (name) => {
    const found = document.definitions?.[name];
    if (!found) throw new Error(`the schema has no definition "${name}"`);
    return found;
  };
  const check = (schema, value, at) => {
    for (const key of Object.keys(schema)) if (!IGNORED.has(key) && !KNOWN.has(key)) throw new Error(`${at}: this validator does not know the keyword "${key}"`);
    if (schema.additionalProperties !== undefined && schema.additionalProperties !== true) throw new Error(`${at}: additionalProperties is not true`);
    if (schema.$ref) return check(definitionOf(schema.$ref.replace("#/definitions/", "")), value, at);

    const errors = (schema.allOf ?? []).flatMap((s) => check(s, value, at));
    if (schema.oneOf) {
      const results = schema.oneOf.map((s) => check(s, value, at));
      const matching = results.filter((r) => r.length === 0).length;
      if (matching !== 1) errors.push(`${at}: matched ${matching} of ${results.length} oneOf branches instead of one (${results.map((r) => r[0] ?? "valid").join(" / ")})`);
    }
    if (schema.if && schema.then && check(schema.if, value, at).length === 0) errors.push(...check(schema.then, value, at));
    if (schema.const !== undefined && value !== schema.const) errors.push(`${at}: expected ${JSON.stringify(schema.const)}, got ${JSON.stringify(value)}`);
    if (schema.enum && !schema.enum.includes(value)) errors.push(`${at}: ${JSON.stringify(value)} is not one of ${JSON.stringify(schema.enum)}`);
    const type = typeOf(value);
    if (schema.type && ![schema.type].flat().some((t) => t === type || (t === "number" && type === "integer"))) errors.push(`${at}: expected type ${[schema.type].flat().join(" or ")}, got ${type}`);
    if (schema.minimum !== undefined && typeof value === "number" && value < schema.minimum) errors.push(`${at}: ${value} is below ${schema.minimum}`);
    if (type === "object") {
      for (const key of schema.required ?? []) if (!(key in value)) errors.push(`${at}: missing required property "${key}"`);
      for (const [key, sub] of Object.entries(schema.properties ?? {})) if (value[key] !== undefined) errors.push(...check(sub, value[key], `${at}.${key}`));
    }
    if (type === "array" && schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${at}: ${value.length} items, and at most ${schema.maxItems} allowed`);
    if (schema.pattern !== undefined && type === "string" && !new RegExp(schema.pattern, "u").test(value)) errors.push(`${at}: ${JSON.stringify(value)} does not match ${schema.pattern}`);
    if (type === "array" && schema.contains && !value.some((item, i) => check(schema.contains, item, `${at}[${i}]`).length === 0)) errors.push(`${at}: no item is of the kind that has to be there`);
    if (type === "array" && schema.items) value.forEach((item, i) => errors.push(...check(schema.items, item, `${at}[${i}]`)));
    return errors;
  };
  return check(definition ? definitionOf(definition) : document, data, "$");
}
