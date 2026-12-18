import {readFile, mkdir, copyFile, writeFile, readdir, unlink} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {courses} from './site/courses.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const target = path.join(root, 'build', 'web');
const shared = [
  'app.mjs', 'icons.mjs', 'model.mjs', 'readiness.mjs', 'celebrate.mjs',
  'mac-window.mjs', 'ui.mjs', 'answer-ui.mjs', 'export.mjs', 'annotations.mjs', 'study.mjs',
  'courses.mjs', ...Object.values(courses).map(c=>c.file), 'style.css', 'mascot.png', 'icon.png',
  'LICENSE.txt',
  'reshi.jpg', 'reshi-44.png', 'reshi-88.png', 'reshi-132.png', 'reshi-176.png',
  'miraitowa.jpg', 'ailing.jpg', 'rice.jpg'
];
const extras = {'main.mjs': 'web-main.mjs', 'style.css': 'web.css', '_headers': '_headers',
  'store.mjs': 'store.mjs', 'account-ui.mjs': 'account-ui.mjs', 'sync.mjs': 'sync.mjs', 'security-ui.mjs':'security-ui.mjs'};
const allowed = new Set([...shared, ...Object.values(extras), 'guest-store.mjs', 'index.html', 'webauthn.js','webauthn-license.txt']);
await mkdir(target, {recursive: true});
for (const item of await readdir(target, {withFileTypes: true})) {
  if (!item.isFile()) throw new Error('Unexpected directory in the web output');
  if (!allowed.has(item.name)) await unlink(path.join(target, item.name));
}
await Promise.all(shared.map(name => copyFile(path.join(root, 'site', name), path.join(target, name))));
await copyFile(path.join(root, 'site/store.mjs'), path.join(target, 'guest-store.mjs'));
await copyFile(path.join(root,'node_modules/@simplewebauthn/browser/dist/bundle/index.umd.min.js'),path.join(target,'webauthn.js'));
await copyFile(path.join(root,'node_modules/@simplewebauthn/browser/LICENSE.md'),path.join(target,'webauthn-license.txt'));
await Promise.all(Object.entries(extras).map(([source, destination]) =>
  copyFile(path.join(root, 'web', source), path.join(target, destination))));
const {version} = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
let html = await readFile(path.join(root, 'site', 'index.html'), 'utf8');
html = html.replace('  <script src="neutralino.js"></script>\n', '')
  .replace('  <script src="neutralino.js"></script>\r\n', '')
  .replace('src="app.mjs"', 'src="web-main.mjs"')
  .replace('</head>', '  <script src="webauthn.js" defer></script>\n</head>')
  .replace('<title>红课题本</title>', '<title>红课题本</title>\n  <meta name="application-version" content="' + version + '">\n  <meta name="description" content="习概、毛概、近代史和思修（思想道德与法治）在线练习、测试、复习和错题本。">')
  .replace('<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="style.css">\n  <link rel="stylesheet" href="web.css">')
  .replace(/  <script nomodule>[\s\S]*?<\/script>/, '  <noscript>请开启 JavaScript 后使用红课题本。</noscript>');
await writeFile(path.join(target, 'index.html'), html.replace(/\r\n/g, '\n'));
console.log('Built ' + allowed.size + ' public files for red.rettheory.top, version ' + version);
