import { readFile, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const packages = [
  ['@babylonjs/core', 'license.md'],
  ['react', 'LICENSE'], ['react-dom', 'LICENSE'], ['scheduler', 'LICENSE'],
  ['ws', 'LICENSE'], ['zod', 'LICENSE'],
];
const sections = [
  'Agent Office - third-party notices',
  'The project source is MIT licensed. Third-party components retain their own licenses.',
  'Generated from installed runtime dependencies by scripts/license-notices.mjs.',
];
for (const [name, licenseFile] of packages) {
  const directory = path.join(root, 'node_modules', ...name.split('/'));
  const metadata = JSON.parse(await readFile(path.join(directory, 'package.json'), 'utf8'));
  const license = await readFile(path.join(directory, licenseFile), 'utf8');
  sections.push(`\n${'='.repeat(72)}\n${name} ${metadata.version} (${metadata.license})\n\n${license.trim()}`);
}
await writeFile(path.join(root, 'THIRD_PARTY_NOTICES.txt'), sections.join('\n\n') + '\n');
await copyFile(path.join(root, 'THIRD_PARTY_NOTICES.txt'), path.join(root, 'dist', 'THIRD_PARTY_NOTICES.txt'));
await copyFile(path.join(root, 'LICENSE'), path.join(root, 'dist', 'LICENSE'));
