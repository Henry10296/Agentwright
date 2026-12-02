// reader unit tests (EVALUATOR-DESIGN.md §9 P2 row): legal grammar subset
// (lists, idents, strings, numbers, the four declared escapes) parses to the
// §3 tree shape; every malformed input throws loud with a position — nothing
// is guessed (§4 fail-loud error strategy).
import assert from "node:assert/strict";
import { test } from "node:test";
import { readSexpr, ident, str, num, list } from "../../dist/eval/reader.js";

test("reader parses atoms: idents, strings, numbers", () => {
  assert.deepEqual(readSexpr("hello"), ident("hello"));
  assert.deepEqual(readSexpr("message.sent"), ident("message.sent"));
  assert.deepEqual(readSexpr('"hi there"'), str("hi there"));
  assert.deepEqual(readSexpr("42"), num(42));
  assert.deepEqual(readSexpr("-3"), num(-3));
  assert.deepEqual(readSexpr("+7"), num(7));
  assert.deepEqual(readSexpr("1_000"), num(1000));
  assert.deepEqual(readSexpr("3.5"), num(3.5));
  // number-looking-but-not tokens stay idents (no guessing)
  assert.deepEqual(readSexpr("-abc"), ident("-abc"));
  assert.deepEqual(readSexpr("2."), ident("2."));
});

test("reader parses nested lists and tolerates surrounding whitespace", () => {
  assert.deepEqual(
    readSexpr('(count (kind "message.sent" user) 1)'),
    list(ident("count"), list(ident("kind"), str("message.sent"), ident("user")), num(1))
  );
  assert.deepEqual(readSexpr("  ( a  b )  "), list(ident("a"), ident("b")));
  assert.deepEqual(readSexpr("()"), list());
});

test("reader decodes exactly the declared escapes: \\\\ \\\" \\n \\t", () => {
  assert.deepEqual(readSexpr('"a\\\\b"'), str("a\\b"));
  assert.deepEqual(readSexpr('"say \\"hi\\""'), str('say "hi"'));
  assert.deepEqual(readSexpr('"l1\\nl2"'), str("l1\nl2"));
  assert.deepEqual(readSexpr('"a\\tb"'), str("a\tb"));
  // observed passthrough: an unknown escape yields the escaped character itself
  assert.deepEqual(readSexpr('"\\q"'), str("q"));
});

test("reader throws loud on malformed input", () => {
  assert.throws(() => readSexpr(""), /unexpected end of input/);
  assert.throws(() => readSexpr("   "), /unexpected end of input/);
  assert.throws(() => readSexpr("(unclosed"), /missing closing/);
  assert.throws(() => readSexpr(")"), /unexpected '\)'/);
  assert.throws(() => readSexpr('"never ended'), /unterminated string/);
  assert.throws(() => readSexpr('"ends with \\'), /unfinished escape/);
  assert.throws(() => readSexpr("atom trailing"), /trailing input/);
  assert.throws(() => readSexpr("(a) (b)"), /trailing input/);
});
