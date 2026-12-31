// Boost-X 20261230 validator. Run: node main.ts
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const PLAY_CODE = "makefun-vest-mantis-lantern";
const FLOOR = 2134386836470653401n;
const BOUNTY = "https://make.fun/bounty/boost-x-daily-20261230-2000";
const errors: string[] = [];
const fail = (msg: string): void => { errors.push(msg); };

function read(name: string): string {
  try {
    return readFileSync(join(root, name), "utf8");
  } catch {
    fail(`${name} missing or unreadable`);
    return "";
  }
}

// X-weighted length: URLs count 23; code points outside the weight-1
// ranges (Latin, general punctuation, etc.) count 2, the rest count 1.
function xWeighted(text: string): number {
  let total = 0;
  const rest = text.replace(/https?:\/\/\S+/g, () => { total += 23; return ""; });
  for (const ch of rest) {
    const cp = ch.codePointAt(0) ?? 0;
    const light =
      cp <= 4351 ||
      (cp >= 8192 && cp <= 8205) ||
      (cp >= 8208 && cp <= 8223) ||
      (cp >= 8242 && cp <= 8247);
    total += light ? 1 : 2;
  }
  return total;
}

// ---- POSTS.json: empty, or 4 distinct ascending Arifegy2 status URLs ----
const postsRaw = read("POSTS.json");
let postIds: bigint[] = [];
if (postsRaw.trim() === "") {
  postIds = [];
} else {
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(postsRaw);
  } catch {
    fail("POSTS.json is not valid JSON");
  }
  const posts: unknown =
    parsed !== null && typeof parsed === "object"
      ? (parsed as { posts?: unknown }).posts
      : undefined;
  if (!Array.isArray(posts)) {
    fail('POSTS.json must be {"posts":[...]}');
  } else if (posts.length !== 0 && posts.length !== 4) {
    fail(`POSTS.json must hold 0 or 4 posts, found ${posts.length}`);
  } else {
    const seen = new Set<string>();
    for (const entry of posts) {
      const m = typeof entry === "string"
        ? entry.match(/^https:\/\/x\.com\/Arifegy2\/status\/(\d+)$/)
        : null;
      if (!m) {
        fail(`POSTS.json entry is not an Arifegy2 status URL: ${String(entry)}`);
        continue;
      }
      if (seen.has(entry as string)) fail(`POSTS.json duplicate URL: ${entry}`);
      seen.add(entry as string);
      postIds.push(BigInt(m[1]));
    }
    for (let i = 1; i < postIds.length; i++) {
      if (postIds[i] <= postIds[i - 1]) {
        fail("POSTS.json status ids must be strictly ascending");
        break;
      }
    }
  }
}

// ---- POST_TEXTS.md: 4 quote targets + 4 quoted texts ----
const textsRaw = read("POST_TEXTS.md");
const entries = [...textsRaw.matchAll(
  /Quote\s+https:\/\/x\.com\/makefunai\/status\/(\d+)[^\n]*\n\s*"([^"\n]+)"/g,
)];
if (entries.length !== 4) {
  fail(`POST_TEXTS.md must hold 4 Quote entries with quoted text, found ${entries.length}`);
}
const targetIds = entries.map((e) => BigInt(e[1]));
if (new Set(targetIds.map(String)).size !== targetIds.length) {
  fail("POST_TEXTS.md quote targets must be distinct");
}
for (const id of targetIds) {
  if (id <= FLOOR) fail(`quote target ${id} is not above floor ${FLOOR}`);
}
for (const pid of postIds) {
  for (const tid of targetIds) {
    if (pid <= tid) fail(`post id ${pid} must be greater than quote target ${tid}`);
  }
}

const texts = entries.map((e) => e[2].trim());
if (new Set(texts).size !== texts.length) {
  fail("POST_TEXTS.md quoted texts must be distinct");
}
texts.forEach((text, i) => {
  const label = `post text ${i + 1}`;
  if (!text.includes("make.fun")) fail(`${label} missing make.fun`);
  if (!text.includes("@makefunai")) fail(`${label} missing @makefunai`);
  const occurrences = text.split(PLAY_CODE).length - 1;
  if (occurrences !== 1) {
    fail(`${label} play code must appear exactly once, found ${occurrences}`);
  }
  const words = text.split(/\s+/).filter(Boolean);
  if (words[words.length - 1] !== PLAY_CODE) {
    fail(`${label} play code must be the last word`);
  }
  const weighted = xWeighted(text);
  if (weighted > 280) fail(`${label} is ${weighted} X-weighted chars, over 280`);
});

// Pairwise: no shared 6-word shingle, ignoring play code/@makefunai/make.fun.
function shingles(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}@]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter((w) => w !== "" && w !== PLAY_CODE && w !== "@makefunai" && w !== "make.fun");
  const out = new Set<string>();
  for (let i = 0; i + 6 <= words.length; i++) {
    out.add(words.slice(i, i + 6).join(" "));
  }
  return out;
}
const shingleSets = texts.map(shingles);
for (let i = 0; i < shingleSets.length; i++) {
  for (let j = i + 1; j < shingleSets.length; j++) {
    for (const s of shingleSets[i]) {
      if (shingleSets[j].has(s)) {
        fail(`post texts ${i + 1} and ${j + 1} share a 6-word shingle: "${s}"`);
      }
    }
  }
}

// ---- README.md: 3 badges linked to the bounty + a plain bounty link ----
const readme = read("README.md");
const badgeUrls = [
  "https://make.fun/badge/boost-x-daily-20261230-2000.svg",
  "https://make.fun/badge/boost-x-daily-20261230-2000/arifegy/boost-x-daily-20261230-2000-makefun/rank.svg",
  "https://make.fun/badge/boost-x-daily-20261230-2000/arifegy/boost-x-daily-20261230-2000-makefun/reward.svg",
];
for (const badge of badgeUrls) {
  const linked = new RegExp(
    `\\[!\\[[^\\]]*\\]\\(${badge.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\)\\]\\(${BOUNTY.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\)`,
  );
  if (!linked.test(readme)) {
    fail(`README.md missing badge ${badge} linked to the bounty`);
  }
}
if (!new RegExp(`(^|\\s)${BOUNTY.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w/-])`, "m").test(readme)) {
  fail("README.md missing a plain bounty link");
}

// ---- verdict ----
if (errors.length > 0) {
  for (const e of errors) console.log(`FAIL: ${e}`);
  process.exit(1);
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR;
if (outDir) {
  try {
    mkdirSync(outDir, { recursive: true });
    copyFileSync(join(root, "POSTS.json"), join(outDir, "POSTS.json"));
  } catch (err) {
    console.log(`FAIL: could not copy POSTS.json to MAKEFUN_OUTPUT_DIR: ${String(err)}`);
    process.exit(1);
  }
}

console.log(
  `PASS: Boost-X 20261230 — ${postIds.length} post(s), ${texts.length} quote texts ` +
  `(X-weighted ${texts.map(xWeighted).join("/")}), ${targetIds.length} targets above floor, ` +
  `README badges + plain link ok${outDir ? ", POSTS.json copied to MAKEFUN_OUTPUT_DIR" : ""}`,
);
process.exit(0);
