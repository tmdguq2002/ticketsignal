import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(resolve(dir, e.name)) : e.name.endsWith('.md') ? [resolve(dir, e.name)] : []);
const files = [resolve(root, 'README.md'), ...walk(resolve(root, 'docs'))];
const stripCode = text => text.replace(/^\s*```[^\n]*\n[\s\S]*?^\s*```\s*$/gm, '');
function anchors(file) {
  const text = stripCode(readFileSync(file, 'utf8'));
  const result = new Set();
  const counts = new Map();
  for (const match of text.matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)) {
    const slug = match[1].toLowerCase().replace(/<[^>]*>/g, '').replace(/[^\p{L}\p{N}\p{M}_\-\s]/gu, '').replace(/\s/g, '-');
    const count = counts.get(slug) || 0;
    result.add(slug + (count ? `-${count}` : ''));
    counts.set(slug, count + 1);
  }
  for (const match of text.matchAll(/\b(?:id|name)=["']([^"']+)["']/g)) result.add(match[1]);
  return result;
}
let checked = 0;
const errors = [];
for (const file of files) {
  const text = stripCode(readFileSync(file, 'utf8'));
  const links = [...text.matchAll(/!?\[[^\]\n]*\]\((<[^>]+>|[^\s)]+)(?:\s+"[^"]*")?\)/g)].map(m => m[1].replace(/^<|>$/g, ''));
  links.push(...[...text.matchAll(/^\s*\[[^\]]+\]:\s*(\S+)/gm)].map(m => m[1]));
  for (const link of links) {
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(link)) continue;
    checked++;
    const [path, hash] = link.split('#');
    const target = path ? resolve(dirname(file), decodeURIComponent(path.split('?')[0])) : file;
    if (!existsSync(target)) errors.push(`${file}: missing ${link}`);
    else if (hash && extname(target) === '.md' && statSync(target).isFile() && !anchors(target).has(decodeURIComponent(hash))) errors.push(`${file}: missing anchor ${link}`);
  }
}
for (const error of errors) console.error(error);
console.log(`${files.length} documents, ${checked} relative links, ${errors.length} errors`);
process.exitCode = errors.length ? 1 : 0;
