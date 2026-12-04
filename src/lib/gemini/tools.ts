import { evaluate, simplify as mathSimplify } from "mathjs";
import { createRequire } from "node:module";
import type { FunctionDeclaration, Tool } from "@google/genai";

const require = createRequire(import.meta.url);
// nerdamer 2.x ships a single bundle (no Calculus.js / Solve.js side imports).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const nerdamer = require("nerdamer") as any;

export type SymbolicOperation =
  | "simplify"
  | "expand"
  | "solve"
  | "differentiate"
  | "integrate";

export interface ArithmeticStepCheck {
  label: string;
  expression: string;
  expected?: number | string;
}

const DISALLOWED_CALC_CHARS = /[^0-9+\-*/().,%\s^eE]/;

/** Strip physics/chem units so mathjs doesn't choke on "2 m/s^2" or "5 s". */
export function stripMathUnits(expression: string): string {
  let s = expression.trim();
  // Compound units
  s = s.replace(
    /\b(m\/s\^?2|m\/s²|ms\^-2|km\/h|km\/hr|m\/s|cm\/s|ft\/s|mph|N\/m|kg\/m\^?3|g\/cm\^?3)\b/gi,
    "",
  );
  // Units after a number (keep algebra variable x alone)
  s = s.replace(
    /(\d)\s*(km|cm|mm|ms|kg|mg|mol|hrs?|mins?|secs?|sec|min|hr|s|m|h|g|N|J|W|Pa|Hz|V|A)\b/gi,
    "$1",
  );
  s = s.replace(
    /\b(km|cm|mm|ms|kg|mg|mol|hrs?|mins?|secs?)\b/gi,
    "",
  );
  return s.replace(/\s+/g, " ").trim();
}

export function extractQuestionFromImage(args: {
  imageMimeType?: string;
  note?: string;
}): { status: string; note: string } {
  return {
    status: "deferred_to_vision_model",
    note:
      args.note ??
      `Vision extraction handled by the teaching agent${args.imageMimeType ? ` (${args.imageMimeType})` : ""}.`,
  };
}

export function calculator(expression: string): {
  expression: string;
  result: number | string;
} {
  let trimmed = expression.trim();
  if (!trimmed) throw new Error("Expression is empty.");

  // Models often pass "2 * 5 = 10" — evaluate the left-hand side only.
  const eqIdx = trimmed.indexOf("=");
  if (eqIdx > 0) {
    trimmed = trimmed.slice(0, eqIdx).trim();
  }
  // Drop trailing claimed results after ≈ or →
  trimmed = trimmed.split(/[≈→]/)[0]?.trim() || trimmed;
  trimmed = stripMathUnits(trimmed);

  if (!trimmed) throw new Error("Expression is empty.");
  if (DISALLOWED_CALC_CHARS.test(trimmed)) {
    // Last resort: keep only math-safe characters
    const scrubbed = trimmed.replace(/[^0-9+\-*/().,%\s^eE]/g, " ").replace(/\s+/g, " ").trim();
    if (!scrubbed || DISALLOWED_CALC_CHARS.test(scrubbed)) {
      throw new Error("Expression contains unsupported characters.");
    }
    trimmed = scrubbed;
  }

  // mathjs treats ^ as power; ** is invalid ("Value expected"). Keep ^.
  const normalized = trimmed
    .replace(/\*\*/g, "^")
    .replace(/(\d)\s*\^\s*/g, "$1^");
  let result: number | string | bigint;
  try {
    result = evaluate(normalized) as number | string | bigint;
  } catch (err) {
    // Fallback: pow() for any remaining power-like forms
    try {
      const powForm = normalized.replace(
        /(\d+(?:\.\d+)?)\s*\^\s*(\d+(?:\.\d+)?)/g,
        "pow($1,$2)",
      );
      result = evaluate(powForm) as number | string | bigint;
    } catch {
      const msg = err instanceof Error ? err.message : "Invalid expression";
      throw new Error(`Calculator could not evaluate "${trimmed}": ${msg}`);
    }
  }

  if (typeof result === "number") {
    if (!Number.isFinite(result)) throw new Error("Result is not finite.");
    return { expression: trimmed, result };
  }
  if (typeof result === "bigint") {
    return { expression: trimmed, result: result.toString() };
  }
  if (typeof result === "string") {
    return { expression: trimmed, result };
  }
  throw new Error("Could not evaluate expression to a numeric result.");
}

export function symbolicMath(
  expression: string,
  operation: SymbolicOperation,
  variable = "x",
): { expression: string; operation: SymbolicOperation; result: string } {
  const expr = expression.trim();
  if (!expr) throw new Error("Expression is empty.");

  let result: string;
  try {
    switch (operation) {
      case "simplify":
        result =
          typeof nerdamer === "function"
            ? String(nerdamer(expr).text?.() ?? nerdamer(expr))
            : String(mathSimplify(expr));
        break;
      case "expand":
        result = String(
          nerdamer.expand?.(expr)?.text?.() ??
            nerdamer(`expand(${expr})`).text?.() ??
            nerdamer(expr),
        );
        break;
      case "solve":
        result = String(
          nerdamer.solve?.(expr, variable)?.text?.() ??
            nerdamer(`solve(${expr}, ${variable})`).text?.() ??
            nerdamer(expr),
        );
        break;
      case "differentiate":
        result = String(
          nerdamer.diff?.(expr, variable)?.text?.() ??
            nerdamer(`diff(${expr}, ${variable})`).text?.() ??
            nerdamer(expr),
        );
        break;
      case "integrate":
        result = String(
          nerdamer.integrate?.(expr, variable)?.text?.() ??
            nerdamer(`integrate(${expr}, ${variable})`).text?.() ??
            nerdamer(expr),
        );
        break;
      default: {
        const _exhaustive: never = operation;
        throw new Error(`Unsupported operation: ${_exhaustive}`);
      }
    }
  } catch (error) {
    if (operation === "simplify") {
      result = String(mathSimplify(expr));
    } else {
      throw error;
    }
  }

  return { expression: expr, operation, result };
}

export function verifyArithmetic(steps: ArithmeticStepCheck[]): {
  allMatch: boolean;
  checks: Array<ArithmeticStepCheck & { computed: number | string; match: boolean }>;
} {
  const checks = steps.map((step) => {
    const { result } = calculator(step.expression);
    const computed = result;
    let match = false;
    if (step.expected === undefined) {
      match = true;
    } else if (
      typeof step.expected === "number" &&
      typeof computed === "number"
    ) {
      match = Math.abs(step.expected - computed) < 1e-9;
    } else {
      match = String(step.expected).trim() === String(computed).trim();
    }
    return { ...step, computed, match };
  });

  return { allMatch: checks.every((c) => c.match), checks };
}

function verifyArithmeticLegacy(
  checks: Array<{ expression: string; claimedResult: string }>,
) {
  return checks.map((check) => {
    try {
      const { result } = calculator(check.expression);
      const claimed = Number(check.claimedResult);
      const numericComputed = typeof result === "number" ? result : Number(result);
      const matches =
        Number.isFinite(claimed) && Number.isFinite(numericComputed)
          ? Math.abs(claimed - numericComputed) < 1e-6
          : String(result).trim() === check.claimedResult.trim();
      return { ...check, computed: String(result), matches };
    } catch (error) {
      return {
        ...check,
        computed: null,
        matches: false,
        error: error instanceof Error ? error.message : "Verification failed",
      };
    }
  });
}

export async function executeGeminiToolCall(
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  return executeTool(name, args);
}

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  switch (name) {
    case "extractQuestionFromImage":
      return extractQuestionFromImage({
        imageMimeType: args.imageMimeType as string | undefined,
        note: args.note as string | undefined,
      });
    case "calculator":
      return calculator(String(args.expression ?? ""));
    case "symbolicMath":
    case "symbolic_math":
      return symbolicMath(
        String(args.expression ?? ""),
        (args.operation as SymbolicOperation) ?? "simplify",
        String(args.variable ?? "x"),
      );
    case "verifyArithmetic":
      return verifyArithmetic((args.steps as ArithmeticStepCheck[]) ?? []);
    case "verify_arithmetic":
      return verifyArithmeticLegacy(
        (args.checks as Array<{ expression: string; claimedResult: string }>) ??
          [],
      );
    case "lesson_planner_notes":
    case "answer_verifier_notes":
      return { recorded: true, ...args };
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export const toolDeclarations: FunctionDeclaration[] = [
  {
    name: "calculator",
    description: "Safely evaluate a numeric arithmetic expression.",
    parametersJsonSchema: {
      type: "object",
      properties: { expression: { type: "string" } },
      required: ["expression"],
      additionalProperties: false,
    },
  },
  {
    name: "symbolic_math",
    description:
      "Symbolic algebra helper for simplify, expand, solve, differentiate, or integrate.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        expression: { type: "string" },
        operation: {
          type: "string",
          enum: ["simplify", "expand", "solve", "differentiate", "integrate"],
        },
        variable: { type: "string" },
      },
      required: ["expression", "operation"],
      additionalProperties: false,
    },
  },
  {
    name: "verify_arithmetic",
    description:
      "Independently recompute numeric expressions and compare to claimed results.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        checks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              expression: { type: "string" },
              claimedResult: { type: "string" },
            },
            required: ["expression", "claimedResult"],
          },
        },
      },
      required: ["checks"],
      additionalProperties: false,
    },
  },
  {
    name: "lesson_planner_notes",
    description:
      "Record an internal teaching plan outline before producing the final lesson JSON.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        subject: { type: "string" },
        topic: { type: "string" },
        outline: { type: "array", items: { type: "string" } },
      },
      required: ["subject", "topic", "outline"],
      additionalProperties: false,
    },
  },
  {
    name: "answer_verifier_notes",
    description:
      "Record verification reasoning and verificationStatus classification.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: [
            "VERIFIED",
            "PARTIALLY_VERIFIED",
            "NEEDS_CLARIFICATION",
            "UNVERIFIED",
          ],
        },
        details: { type: "string" },
      },
      required: ["status", "details"],
      additionalProperties: false,
    },
  },
];

export const geminiTools: Tool[] = [{ functionDeclarations: toolDeclarations }];