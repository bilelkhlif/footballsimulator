/**
 * Reconstruit la distribution three.js r187 WebGPU depuis le paquet npm épinglé, ou la compare (--check).
 * Le patch retire le backend WebGL, le repli du moteur et le rendu XR WebGL ; audit.mjs contrôle le graphe et les modules produits.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§3 et §4).
 */
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, unlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditBuild, sha256 } from './audit.mjs';

const version = '0.187.0';
const revision = '7e89746a687bb88271253698fa108b1dd59825d0';
const archiveUrl = `https://registry.npmjs.org/three/-/three-${version}.tgz`;
const archiveDigest = 'ff540832ded0cfe919764d24a3d88f3e2a05f23303f876423e4f893841e90728';
const licenseDigest = '8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc';
const earcutLicenseDigest = '324139c19d87af03fda38afea1590e00ca354c4159bdb2ae9e9cec070cfa46a8';
const toolDirectory = fileURLToPath(new URL('.', import.meta.url));
const repo = path.resolve(toolDirectory, '../..');
const vendor = path.join(repo, 'vendor/three-r187-webgpu');

/**
 * Lit l'archive npm de three.js (ou THREE_ARCHIVE) et vérifie son empreinte épinglée.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Reconstruction de three.js
 */
async function verifiedArchive() {
  let bytes;
  if (process.env.THREE_ARCHIVE) {
    bytes = await readFile(process.env.THREE_ARCHIVE);
  } else {
    const response = await fetch(archiveUrl, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`Three.js archive download returned HTTP ${response.status}.`);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  const digest = sha256(bytes);
  if (digest !== archiveDigest) throw new Error(`Three.js archive SHA-256 mismatch: ${digest}`);
  return bytes;
}

/**
 * Installe esbuild et Acorn, épinglés, dans le dossier temporaire.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Reconstruction de three.js
 */
async function loadTools(staging) {
  const directory = path.join(staging, 'builder');
  await mkdir(directory);
  await Promise.all(['package.json', 'package-lock.json'].map((file) => (
    copyFile(path.join(toolDirectory, file), path.join(directory, file))
  )));
  const args = ['ci', '--ignore-scripts', '--prefer-offline', '--include=dev', '--include=optional', '--no-audit', '--no-fund'];
  const [program, commandArgs] = process.platform === 'win32'
    ? ['cmd.exe', ['/d', '/c', 'npm.cmd', ...args]]
    : ['npm', args];
  execFileSync(program, commandArgs, { cwd: directory, stdio: 'inherit' });
  const require = createRequire(path.join(directory, 'package.json'));
  return { esbuild: require('esbuild'), acorn: require('acorn') };
}

/**
 * Extrait, corrige, compile et audite three.js dans un dossier temporaire.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Reconstruction de three.js
 */
async function compile(staging) {
  const archiveFile = path.join(staging, 'three.tgz');
  await writeFile(archiveFile, await verifiedArchive());
  execFileSync('tar', ['-xzf', archiveFile, 'package/src', 'package/examples/jsm/controls/OrbitControls.js', 'package/package.json', 'package/LICENSE'], {
    cwd: staging,
    stdio: 'inherit',
  });
  const source = path.join(staging, 'package');
  const metadata = JSON.parse(await readFile(path.join(source, 'package.json'), 'utf8'));
  const license = await readFile(path.join(source, 'LICENSE'));
  if (metadata.name !== 'three' || metadata.version !== version || metadata.license !== 'MIT' || sha256(license) !== licenseDigest) {
    throw new Error('Unrecognized Three.js source package or license.');
  }
  const earcutLicense = await readFile(path.join(repo, 'LICENSES', 'ISC.txt'));
  if (sha256(earcutLicense) !== earcutLicenseDigest) throw new Error('Unrecognized Earcut 3.0.2 license notice.');
  execFileSync('git', ['apply', '--whitespace=error', path.join(toolDirectory, 'three-webgpu.patch')], {
    cwd: source,
    stdio: 'inherit',
  });

  const { esbuild, acorn } = await loadTools(staging);
  const result = await esbuild.build({
    absWorkingDir: source,
    entryPoints: {
      three: path.posix.join('src', 'Three.WebGPU.js'),
      'three.tsl': path.posix.join('src', 'Three.TSL.js'),
      'addons/controls/OrbitControls': 'examples/jsm/controls/OrbitControls.js',
    },
    outdir: 'dist',
    outExtension: { '.js': '.mjs' },
    chunkNames: 'chunks/[name]-[hash]',
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    bundle: true,
    splitting: true,
    metafile: true,
    write: false,
    legalComments: 'none',
    banner: { js: `/*! Three.js r187 WebGPU derivative of ${revision}. Copyright © 2010-2026 three.js authors. MIT, see LICENSE. Earcut 3.0.2 copyright (c) 2024, Mapbox. ISC, see LICENSE-earcut. */` },
    plugins: [{
      name: 'use-the-same-three-core-for-orbit-controls',
      setup(context) {
        context.onResolve({ filter: /^three$/ }, () => ({ path: path.join(source, 'src', 'Three.Core.js') }));
      },
    }],
  }).finally(esbuild.stop);

  const artifacts = new Map(result.outputFiles.map((file) => [
    path.relative(path.join(source, 'dist'), file.path).split(path.sep).join('/'), file,
  ]).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0));
  if (process.env.THREE_GRAPH_FILE) await writeFile(process.env.THREE_GRAPH_FILE, `${JSON.stringify(result.metafile, null, 2)}\n`);
  const audit = await auditBuild({ metafile: result.metafile, artifacts, parse: acorn.parse, appDirectory: path.join(repo, 'src') });
  const files = new Map([...artifacts].map(([file, artifact]) => [file, Buffer.from(artifact.contents)]));
  files.set('LICENSE', license);
  files.set('LICENSE-earcut', earcutLicense);
  files.set('build-info.json', Buffer.from(`${JSON.stringify({
    upstream: { version, revision, archiveUrl, archiveSha256: archiveDigest, licenseSha256: licenseDigest },
    bundledLibraries: { earcut: { version: '3.0.2', license: 'ISC', licenseSha256: earcutLicenseDigest } },
    tooling: { esbuild: esbuild.version, acorn: acorn.version },
    ...audit,
  }, null, 2)}\n`));
  return { files, audit };
}

/**
 * Écrit les fichiers produits, ou les compare octet par octet, et refuse un module partagé périmé.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Reconstruction de three.js
 */
async function saveOrCheck(files, check) {
  for (const [name, expected] of files) {
    const file = path.join(vendor, name);
    if (check) {
      if (!(await readFile(file)).equals(expected)) throw new Error(`Rebuild differs from ${name}.`);
    } else {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, expected);
    }
  }
  const chunkDirectory = path.join(vendor, 'chunks');
  for (const entry of await readdir(chunkDirectory, { withFileTypes: true })) {
    if (!entry.isFile() || !/^chunk-[A-Z0-9]+\.mjs$/.test(entry.name) || files.has(`chunks/${entry.name}`)) continue;
    if (check) throw new Error(`Stale generated chunk ${entry.name}.`);
    await unlink(path.join(chunkDirectory, entry.name));
  }
}

const args = process.argv.slice(2);
if (args.length > 1 || args.some((arg) => arg !== '--check')) {
  throw new Error('Usage: node tools/three-webgpu/build.mjs [--check]');
}
const staging = await mkdtemp(path.join(tmpdir(), 'football-three-'));
try {
  const { files, audit } = await compile(staging);
  await saveOrCheck(files, args[0] === '--check');
  console.log(`Three.js ${version}: ${audit.upstreamModules} source modules, ${audit.dependencyEdges} internal edges, ${audit.graphSha256} graph SHA-256`);
  for (const [file, { sha256: digest }] of Object.entries(audit.artifacts)) console.log(`${digest}  ${file}`);
} finally {
  await rm(staging, { recursive: true, force: true, maxRetries: 5 });
}
