import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, extname, resolve } from "node:path";
import { getLeadingCommentRanges, getTrailingCommentRanges, SyntaxKind } from "typescript/ast";
import { API } from "typescript/sync";

const SCRIPT_DIRECTIVE =
  /^(?:\/\/\/\s*<|\/[/*]+!?\s*(?:biome-ignore|@ts-expect-error|@license|@preserve|SPDX-))/;
const HASH_DIRECTIVE =
  /^#(?:!|\s*(?:syntax=|hadolint ignore=|yamllint |noqa|type:|SPDX-|v\d+\.\d+\.\d+$))/;
const PYTHON_METADATA = /^# \/\/\/ script\n(?:#(?: .*)?\n)*?# \/\/\/$/gm;

const typescript = new API();

function scriptComments(text, path) {
  using retained = typescript.createSourceFile(resolve(path), text);
  const source = retained.sourceFile;
  const found = new Map();
  const visit = (node) => {
    if (node.kind === SyntaxKind.JsxText) return;
    const children = node.getChildren(source);
    if (children.length > 0) {
      children.forEach(visit);
      return;
    }
    const ranges = [
      ...(getLeadingCommentRanges(text, node.pos) ?? []),
      ...(getTrailingCommentRanges(text, node.pos) ?? []),
    ];
    for (const { pos, end } of ranges) {
      if (end <= node.getStart(source)) found.set(pos, text.slice(pos, end));
    }
  };
  visit(source);
  return [...found].filter(([, comment]) => !SCRIPT_DIRECTIVE.test(comment));
}

function matchesOutsideStrings(text, comment) {
  const token = new RegExp(`"(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|(${comment})`, "gm");
  return [...text.matchAll(token)]
    .filter((match) => match[1] !== undefined)
    .map((match) => [match.index, match[1]]);
}

const blockComments = (text) =>
  matchesOutsideStrings(text, String.raw`\/\*[\s\S]*?\*\/`).filter(
    ([, comment]) => !SCRIPT_DIRECTIVE.test(comment),
  );
const jsonComments = (text) => matchesOutsideStrings(text, String.raw`\/\*[\s\S]*?\*\/|\/\/[^\n]*`);
const hashComments = (text) =>
  matchesOutsideStrings(
    text.replace(PYTHON_METADATA, (block) => block.replace(/[^\n]/g, " ")),
    String.raw`(?<![^\s])#[^\n]*`,
  ).filter(([, comment]) => !HASH_DIRECTIVE.test(comment));
const dockerComments = (text) =>
  [...text.matchAll(/^[ \t]*(#[^\n]*)/gm)]
    .map((match) => [match.index, match[1]])
    .filter(([, comment]) => !HASH_DIRECTIVE.test(comment));

const SCANNERS = {
  ...Object.fromEntries(
    [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"].map((ext) => [
      ext,
      scriptComments,
    ]),
  ),
  ".css": blockComments,
  ".json": jsonComments,
  ".jsonc": jsonComments,
  ".yaml": hashComments,
  ".yml": hashComments,
  ".toml": hashComments,
  ".py": hashComments,
  ".sh": hashComments,
};

function scannerFor(path) {
  return basename(path).startsWith("Dockerfile") ? dockerComments : SCANNERS[extname(path)];
}

const paths = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], {
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
})
  .split("\0")
  .filter((path) => path && basename(path) !== "pnpm-lock.yaml" && existsSync(path))
  .sort();

for (const path of paths) {
  const scan = scannerFor(path);
  if (!scan) continue;
  const text = readFileSync(path, "utf8");
  for (const [position, comment] of scan(text, path)) {
    process.exitCode = 1;
    const line = text.slice(0, position).split("\n").length;
    console.error(`${path}:${line}: ${comment.split("\n", 1)[0]}`);
  }
}
typescript.close();
if (process.exitCode) console.error("Comments are not allowed. Rename or restructure instead.");
