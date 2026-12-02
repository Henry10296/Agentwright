/**
 * S-expression reader (EVALUATOR-DESIGN.md §3): kernel representation for the
 * checkpoint rule trees. The author surface stays JSON (contract configs); the
 * reader only serves the kernel side — desugar.ts emits trees, the evaluator
 * consumes them. Closed grammar subset: lists, idents, strings, numbers. The
 * only string escapes are \\ and \" (plus \n / \t); no comments, no quoted
 * lists, exactly one top-level form. Pure and total: every malformed input
 * throws with a position, nothing is guessed (fail-loud error strategy,
 * EVALUATOR-DESIGN.md §4).
 */

export type Sexpr =
  | { readonly kind: "ident"; readonly value: string }
  | { readonly kind: "string"; readonly value: string }
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "list"; readonly items: readonly Sexpr[] };

/** Tree-building shorthands used by desugar.ts and the tests. */
export const ident = (value: string): Sexpr => ({ kind: "ident", value });
export const str = (value: string): Sexpr => ({ kind: "string", value });
export const num = (value: number): Sexpr => ({ kind: "number", value });
export const list = (...items: Sexpr[]): Sexpr => ({ kind: "list", items });

const ATOM_END = /[\s()"]/;

export function readSexpr(input: string): Sexpr {
  let pos = 0;
  const skipWhitespace = () => {
    while (pos < input.length && /\s/.test(input[pos]!)) pos += 1;
  };

  function parse(): Sexpr {
    skipWhitespace();
    if (pos >= input.length) throw new Error("s-expression reader: unexpected end of input");
    const ch = input[pos]!;
    if (ch === "(") {
      pos += 1;
      const items: Sexpr[] = [];
      skipWhitespace();
      while (pos < input.length && input[pos] !== ")") {
        items.push(parse());
        skipWhitespace();
      }
      if (pos >= input.length) throw new Error("s-expression reader: missing closing ')'");
      pos += 1;
      return { kind: "list", items };
    }
    if (ch === ")") throw new Error(`s-expression reader: unexpected ')' at ${pos}`);
    if (ch === '"') {
      pos += 1;
      let value = "";
      while (pos < input.length && input[pos] !== '"') {
        const c = input[pos]!;
        if (c === "\\") {
          const esc = input[pos + 1];
          if (esc === undefined) throw new Error("s-expression reader: unfinished escape at end of input");
          value += esc === "n" ? "\n" : esc === "t" ? "\t" : esc;
          pos += 2;
          continue;
        }
        value += c;
        pos += 1;
      }
      if (pos >= input.length) throw new Error(`s-expression reader: unterminated string starting at ${pos}`);
      pos += 1;
      return { kind: "string", value };
    }
    const start = pos;
    while (pos < input.length && !ATOM_END.test(input[pos]!)) pos += 1;
    const raw = input.slice(start, pos);
    if (!raw) throw new Error(`s-expression reader: unexpected character '${ch}' at ${start}`);
    // The grammar admits `_` digit separators (1_000), but Number() rejects
    // them and would silently yield NaN — strip before converting (§4: nothing
    // is guessed, no silent NaN in evaluation position).
    if (/^[-+]?[0-9][0-9_]*(\.[0-9]+)?$/.test(raw)) return { kind: "number", value: Number(raw.replace(/_/g, "")) };
    return { kind: "ident", value: raw };
  }

  const form = parse();
  skipWhitespace();
  if (pos < input.length) throw new Error(`s-expression reader: trailing input after top-level form at ${pos}`);
  return form;
}
