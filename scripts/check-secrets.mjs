// נכשל אם קובץ שנמצא ב-git מכיל מפתח, או אם .env נכנס ל-git.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const PATTERNS = [/sk-ant-[\w-]{10,}/, /pat[A-Za-z0-9]{14}\.[a-f0-9]{20,}/, /postgres(ql)?:\/\/[^\s:]+:[^\s@]+@/];
const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const bad = files.filter((f) => /(^|\/)\.env(\.|$)/.test(f) && !f.endsWith(".env.example"));
for (const file of files) if (PATTERNS.some((p) => p.test(readFileSync(file, "utf8")))) bad.push(file);
if (bad.length) {
  console.error("חשד לסוד בקבצים:", bad.join(", "));
  process.exit(1);
}
console.log(`${files.length} קבצים נסרקו, אין סודות`);
