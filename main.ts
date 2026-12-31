import { readFileSync, copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const PLAY_CODE = "makefun-vest-mantis-lantern";
const FLOOR = 2134386836470653401n;
let passed = 0;
const failures = [];
function check(name, ok) {
  if (ok) passed++;
  else failures.push(name);
}
function weighted(text) {
  let n = 0;
  const noUrls = text.replace(/https?:\/\/\S+/g, () => { n += 23; return ""; });
  for (const ch of noUrls) n += ch.codePointAt(0) > 0x1100 ? 2 : 1;
  return n;
}

const postsRaw = readFileSync(join(here, "POSTS.json"), "utf8");
let posts = null;
try { posts = JSON.parse(postsRaw).posts; } catch { posts = null; }
check("POSTS.json parses with posts array", Array.isArray(posts));
const list = Array.isArray(posts) ? posts : [];
check("posts empty or exactly four", list.length === 0 || list.length === 4);
const ids = [];
for (const url of list) {
  const m = /^https:\/\/x\.com\/Arifegy2\/status\/(\d+)$/.exec(url);
  check(`post url shape ${url}`, !!m);
  if (m) ids.push(BigInt(m[1]));
}
check("post ids distinct", new Set(ids.map(String)).size === ids.length);
check("post ids ascending", ids.every((v, i) => i === 0 || v > ids[i - 1]));

const texts = readFileSync(join(here, "POST_TEXTS.md"), "utf8");
const quoted = [...texts.matchAll(/^\s+"([^"]+)"$/gm)].map((m) => m[1]);
check("four quoted texts", quoted.length === 4);
for (const [i, t] of quoted.entries()) {
  check(`text ${i + 1} has make.fun`, t.includes("make.fun"));
  check(`text ${i + 1} has @makefunai`, t.includes("@makefunai"));
  check(`text ${i + 1} ends with play code`, t.trimEnd().endsWith(PLAY_CODE));
  check(`text ${i + 1} play code once`, t.split(PLAY_CODE).length === 2);
  check(`text ${i + 1} within 280 weighted`, weighted(t) <= 280);
}
check("texts distinct", new Set(quoted).size === quoted.length);

function sixWordShingles(text) {
  const cleaned = text
    .split(PLAY_CODE).join(" ")
    .replace(/@makefunai/gi, " ")
    .replace(/make\.fun/gi, " ")
    .toLowerCase();
  const words = cleaned.match(/[\p{L}\p{N}]+/gu) ?? [];
  const shingles = new Set();
  for (let i = 0; i + 6 <= words.length; i++) {
    shingles.add(words.slice(i, i + 6).join(" "));
  }
  return shingles;
}
const shingleSets = quoted.map(sixWordShingles);
for (let i = 0; i < quoted.length; i++) {
  for (let j = i + 1; j < quoted.length; j++) {
    const shared = [...shingleSets[i]].filter((s) => shingleSets[j].has(s));
    check(
      `texts ${i + 1} and ${j + 1} share no 6-word shingle${shared.length ? `: ${shared.join(" | ")}` : ""}`,
      shared.length === 0,
    );
  }
}

const targets = [...texts.matchAll(/Quote https:\/\/x\.com\/makefunai\/status\/(\d+)/g)].map((m) => BigInt(m[1]));
check("four pool targets", targets.length === 4);
check("targets distinct", new Set(targets.map(String)).size === targets.length);
for (const id of targets) check(`target ${id} above floor`, id > FLOOR);
for (const id of ids) check(`post ${id} newer than targets`, targets.every((t) => id > t));

const BOUNTY_URL = "https://make.fun/bounty/boost-x-daily-20261230-2000";
const BADGES = [
  ["badge.svg", "https://make.fun/badge/boost-x-daily-20261230-2000.svg"],
  ["rank.svg", "https://make.fun/badge/boost-x-daily-20261230-2000/arifegy/boost-x-daily-20261230-2000-makefun/rank.svg"],
  ["reward.svg", "https://make.fun/badge/boost-x-daily-20261230-2000/arifegy/boost-x-daily-20261230-2000-makefun/reward.svg"],
];
const readme = readFileSync(join(here, "README.md"), "utf8");
for (const [name, badgeUrl] of BADGES) {
  check(
    `README.md ${name} badge linked to bounty boost-x-daily-20261230-2000`,
    readme.includes(`](${badgeUrl})](${BOUNTY_URL})`),
  );
}
check(
  "README.md plain bounty link",
  new RegExp(`^Plain link: ${BOUNTY_URL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "m").test(readme),
);

if (process.env.MAKEFUN_OUTPUT_DIR) {
  mkdirSync(process.env.MAKEFUN_OUTPUT_DIR, { recursive: true });
  copyFileSync(join(here, "POSTS.json"), join(process.env.MAKEFUN_OUTPUT_DIR, "POSTS.json"));
  check("copied POSTS.json to output dir", true);
}

if (failures.length) {
  for (const f of failures) console.log(`FAIL ${f}`);
  console.log(`${passed} passed, ${failures.length} failed`);
  process.exit(1);
}
console.log(`PASS ${passed}/${passed} checks, ${list.length} posts`);
