// Validator for the Boost-X Daily 20261230 make.fun entry.
// No dependencies. It checks the recorded posts, the four drafted quote
// texts, the README badges, the licence and the owner record, prints a
// PASS/FAIL line for every check, and exits 0 only when all of them pass.
// Run: node main.ts
// MAKEFUN_BOT_DIR points the checks at another copy of these files;
// MAKEFUN_OUTPUT_DIR additionally copies POSTS.json into that directory.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const FLOOR = 2134386836470653401n;
const CODE = "makefun-vest-mantis-lantern";
const BOUNTY = "https://make.fun/bounty/boost-x-daily-20261230-2000";
const POOL = [
  "https://x.com/makefunai/status/2138196990378790947",
  "https://x.com/makefunai/status/2138196498731155676",
  "https://x.com/makefunai/status/2138125667396935809",
  "https://x.com/makefunai/status/2138125125321113842",
];
const BADGES = [
  "https://make.fun/badge/boost-x-daily-20261230-2000.svg",
  "https://make.fun/badge/boost-x-daily-20261230-2000/arifegy/boost-x-daily-20261230-2000-makefun/rank.svg",
  "https://make.fun/badge/boost-x-daily-20261230-2000/arifegy/boost-x-daily-20261230-2000-makefun/reward.svg",
];
const OWN_POST = /^https:\/\/x\.com\/Arifegy2\/status\/(\d+)$/;
const POOL_POST = /^https:\/\/x\.com\/makefunai\/status\/(\d+)$/;

const outcomes: boolean[] = [];
function expect(label: string, ok: boolean, detail = ""): boolean {
  outcomes.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  return ok;
}

function baseDir(): string {
  const override = process.env.MAKEFUN_BOT_DIR;
  if (override && override.trim() !== "") return resolve(override);
  const beside = dirname(fileURLToPath(import.meta.url));
  if (existsSync(join(beside, "POSTS.json"))) return beside;
  return existsSync(join(process.cwd(), "POSTS.json")) ? process.cwd() : beside;
}
const BASE = baseDir();

function slurp(rel: string): string | null {
  try {
    return readFileSync(join(BASE, rel), "utf8");
  } catch {
    return null;
  }
}

function jsonOrNull(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function statusId(url: string, pattern: RegExp): bigint | null {
  const hit = pattern.exec(url);
  if (!hit) return null;
  try {
    return BigInt(hit[1]);
  } catch {
    return null;
  }
}

// X counts a link as 23 characters and wide glyphs as two.
function weighted(text: string): number {
  let total = 0;
  const withoutLinks = text.replace(/https?:\/\/\S+/g, () => {
    total += 23;
    return "";
  });
  for (const glyph of withoutLinks) {
    const cp = glyph.codePointAt(0) ?? 0;
    const wide =
      (cp >= 0x1100 && cp <= 0x115f) ||
      (cp >= 0x2e80 && cp <= 0xa4cf) ||
      (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xfe30 && cp <= 0xfe4f) ||
      (cp >= 0xff00 && cp <= 0xff60) ||
      (cp >= 0x1f300 && cp <= 0x1f9ff) ||
      (cp >= 0x20000 && cp <= 0x3fffd);
    total += wide ? 2 : 1;
  }
  return total;
}

function howMany(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

// Words that belong to the draft itself, with the required tokens removed,
// so two drafts cannot look distinct only through shared boilerplate.
function ownWords(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replaceAll(CODE, " ")
    .replaceAll("@makefunai", " ")
    .replaceAll("make.fun", " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ");
  return cleaned.split(/\s+/).filter((word) => word !== "");
}

function checkPosts(): void {
  const raw = slurp("POSTS.json");
  if (!expect("POSTS.json readable", raw !== null)) return;
  const parsed = jsonOrNull(raw as string);
  if (!expect("POSTS.json is valid JSON", parsed !== undefined)) return;
  const posts =
    parsed !== null && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)["posts"]
      : undefined;
  if (!expect("POSTS.json carries a posts array", Array.isArray(posts))) return;
  const list = posts as unknown[];
  const skeleton = list.length === 0;
  expect(
    "POSTS.json is the empty skeleton or lists exactly 4 posts",
    skeleton || list.length === 4,
    `${list.length} post(s)`,
  );
  if (skeleton) return;
  if (!expect("every recorded post is a string", list.every((p) => typeof p === "string"))) return;
  const urls = list as string[];
  expect("recorded post URLs are all different", new Set(urls).size === urls.length);
  const ids = urls.map((url) => statusId(url, OWN_POST));
  if (
    !expect(
      "every recorded post matches https://x.com/Arifegy2/status/<digits>",
      ids.every((id) => id !== null),
    )
  )
    return;
  const numeric = ids as bigint[];
  expect(
    "recorded post ids climb strictly",
    numeric.every((id, i) => i === 0 || id > numeric[i - 1]),
  );
  expect(
    "every recorded post id clears the floor",
    numeric.every((id) => id > FLOOR),
    `floor ${FLOOR.toString()}`,
  );
  const poolIds = POOL.map((url) => statusId(url, POOL_POST));
  expect(
    "every recorded post id is newer than every pool target",
    poolIds.every((id) => id !== null) &&
      numeric.every((id) => poolIds.every((poolId) => id > (poolId as bigint))),
  );
}

function checkTexts(): void {
  const md = slurp("POST_TEXTS.md");
  if (!expect("POST_TEXTS.md readable", md !== null)) return;
  const content = md as string;
  for (const target of POOL) {
    expect(`POST_TEXTS.md names pool target ${target}`, content.includes(target));
    const id = statusId(target, POOL_POST);
    expect(`pool target clears the floor: ${target}`, id !== null && id > FLOOR);
  }
  const drafts = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 2 && line.startsWith('"') && line.endsWith('"'))
    .map((line) => line.slice(1, -1));
  expect("exactly 4 drafted quote texts", drafts.length === 4, `${drafts.length} found`);
  drafts.forEach((draft, index) => {
    const n = index + 1;
    const words = draft.trim().split(/\s+/);
    const length = weighted(draft);
    const own = ownWords(draft).length;
    expect(`draft ${n} mentions make.fun`, draft.includes("make.fun"));
    expect(`draft ${n} mentions @makefunai`, draft.includes("@makefunai"));
    expect(`draft ${n} ends with the play code`, words[words.length - 1] === CODE);
    expect(`draft ${n} carries the play code once`, howMany(draft, CODE) === 1);
    expect(`draft ${n} fits 280 X-weighted characters`, length <= 280, `${length} weighted`);
    expect(`draft ${n} has at least 12 words of its own`, own >= 12, `${own} own words`);
  });
  const ownForms = drafts.map((draft) => ownWords(draft).join(" "));
  expect("drafts differ in their own words", new Set(ownForms).size === ownForms.length);
  const seen = new Map<string, number>();
  let clashes = 0;
  drafts.forEach((draft, index) => {
    const words = ownWords(draft);
    for (let at = 0; at + 6 <= words.length; at += 1) {
      const window = words.slice(at, at + 6).join(" ");
      const owner = seen.get(window);
      if (owner === undefined) seen.set(window, index);
      else if (owner !== index) clashes += 1;
    }
  });
  expect("no two drafts share a 6-word run", clashes === 0, `${clashes} shared`);
}

function checkReadme(): void {
  const readme = slurp("README.md");
  if (!expect("README.md readable", readme !== null)) return;
  const content = readme as string;
  expect("README.md links the bounty page", content.includes(BOUNTY));
  for (const badge of BADGES) {
    expect(`README.md embeds badge ${badge}`, content.includes(badge));
  }
}

function checkLicenceAndOwner(): void {
  const licence = slurp("LICENSE");
  if (expect("LICENSE readable", licence !== null)) {
    const content = licence as string;
    expect("LICENSE is MIT", content.includes("MIT"));
    expect("LICENSE names Arif Egy Cahyono", content.includes("Arif Egy Cahyono"));
  }
  const ownerRaw = slurp(join(".makefun", "owner.json"));
  if (!expect(".makefun/owner.json readable", ownerRaw !== null)) return;
  const owner = jsonOrNull(ownerRaw as string);
  if (!expect(".makefun/owner.json is valid JSON", owner !== undefined)) return;
  const wallet =
    owner !== null && typeof owner === "object"
      ? (owner as Record<string, unknown>)["wallet"]
      : undefined;
  expect(
    "owner wallet looks like a wallet address",
    typeof wallet === "string" && wallet.length >= 32,
    typeof wallet === "string" ? `${wallet.length} chars` : "missing",
  );
}

function copyOut(): void {
  const out = process.env.MAKEFUN_OUTPUT_DIR;
  if (!out || out.trim() === "") return;
  try {
    mkdirSync(out, { recursive: true });
    copyFileSync(join(BASE, "POSTS.json"), join(out, "POSTS.json"));
    expect("POSTS.json copied to MAKEFUN_OUTPUT_DIR", true, out);
  } catch (error) {
    expect(
      "POSTS.json copied to MAKEFUN_OUTPUT_DIR",
      false,
      error instanceof Error ? error.message : String(error),
    );
  }
}

checkPosts();
checkTexts();
checkReadme();
checkLicenceAndOwner();
copyOut();
const passed = outcomes.filter(Boolean).length;
const ok = passed === outcomes.length;
console.log(`${ok ? "PASS" : "FAIL"} summary: ${passed}/${outcomes.length} checks passed`);
process.exitCode = ok ? 0 : 1;
