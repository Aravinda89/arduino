// Copies the sketches into course/sketches.js so the page can show them.
// Run after you edit a sketch:  node course/build.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
const root = process.argv[2] ?? here + '../sketches/';
// Never copy your real Wi-Fi password into the page.
const BLANK = `// Type your own Wi-Fi details here. Never share or upload this file.
#define WIFI_NAME     "your-wifi-name"
#define WIFI_PASSWORD "your-wifi-password"
`;
const all = {};
for (const name of readdirSync(root).sort()) {
  const files = readdirSync(`${root}/${name}`).sort((a, b) => b.endsWith('.ino') - a.endsWith('.ino'));
  all[name] = Object.fromEntries(files.map(f => [f, f === 'arduino_secrets.h' ? BLANK : readFileSync(`${root}/${name}/${f}`, 'utf8').replace(/\r/g, '')]));
}
writeFileSync(here + 'sketches.js', 'const SKETCHES = ' + JSON.stringify(all, null, 1).replace(/<\//g, '<\\/') + ';\n');
console.log(Object.keys(all).length + ' sketches written');
