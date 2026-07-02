import vm from "node:vm";
import type { ValidationKind, ValidationStatus } from "@agentwright/core";

export type ValidationResult = {
  kind: ValidationKind;
  status: ValidationStatus;
  summary: string;
  data?: unknown;
};

export function validateHtmlSyntax(html: string): ValidationResult {
  const scripts = extractScriptBodies(html);
  try {
    for (const script of scripts) {
      new vm.Script(script);
    }
    return {
      kind: "html.syntax",
      status: "passed",
      summary: scripts.length > 0 ? `HTML inline script syntax passed for ${scripts.length} script block(s).` : "HTML contains no script blocks; syntax check passed."
    };
  } catch (error) {
    return {
      kind: "html.syntax",
      status: "failed",
      summary: `HTML inline script syntax failed: ${String(error)}`
    };
  }
}

export function validateContainsCanvas(html: string): ValidationResult {
  return containsPattern("html.contains_canvas", html, /<canvas[\s>]/i, "HTML contains a canvas element.", "HTML does not contain a canvas element.");
}

export function validateContainsScript(html: string): ValidationResult {
  return containsPattern("html.contains_script", html, /<script[\s>]/i, "HTML contains a script element.", "HTML does not contain a script element.");
}

export function validateContainsControlsText(html: string): ValidationResult {
  return containsPattern("html.contains_controls_text", html, /\b(controls?|arrow|wasd|space|mouse|click|goal|objective)\b/i, "HTML exposes goal or controls text.", "HTML does not expose goal or controls text.");
}

function containsPattern(kind: ValidationKind, input: string, pattern: RegExp, pass: string, fail: string): ValidationResult {
  const passed = pattern.test(input);
  return {
    kind,
    status: passed ? "passed" : "failed",
    summary: passed ? pass : fail
  };
}

function extractScriptBodies(html: string): string[] {
  const scripts: string[] = [];
  const pattern = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) {
    scripts.push(match[1] ?? "");
  }
  return scripts;
}
