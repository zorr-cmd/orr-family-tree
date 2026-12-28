#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, '.vite-dist');
const assetsDir = path.join(root, 'assets');

const env = {
  ...process.env,
  VITE_BASE_PATH: process.env.VITE_BASE_PATH || '/orr-family-tree/',
  VITE_STATIC_SITE: 'true',
};

execSync('npx tsc -b', { cwd: root, stdio: 'inherit', env });
execSync('npx vite build', { cwd: root, stdio: 'inherit', env });

const builtHtmlPath = path.join(distDir, 'ui-template.html');
if (!fs.existsSync(builtHtmlPath)) {
  throw new Error('Expected .vite-dist/ui-template.html after vite build');
}
let html = fs.readFileSync(builtHtmlPath, 'utf-8');
const noindexTag = '    <meta name="robots" content="noindex, nofollow, noarchive" />\n';
if (!html.includes('noindex')) {
  html = html.replace('</head>', noindexTag + '</head>');
}

fs.rmSync(assetsDir, { recursive: true, force: true });
fs.cpSync(path.join(distDir, 'assets'), assetsDir, { recursive: true });
fs.writeFileSync(path.join(root, 'index.html'), html, 'utf-8');
fs.rmSync(distDir, { recursive: true, force: true });
console.log('Updated root index.html and assets/ for GitHub Pages.');
