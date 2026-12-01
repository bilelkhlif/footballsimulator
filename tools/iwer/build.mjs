/**
 * Reconstruit la distribution IWER WebGPU depuis le paquet npm épinglé, ou la compare (--check).
 * Le patch retire les couches, liaisons et tampons WebGL ; toute trace d'API graphique ancienne arrête la reconstruction.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§3 et §4).
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const IWER_VERSION = '2.7.0';
const IWER_REVISION = '0539880def0d4450f06327a940fb7bd29d015d8a';
const IWER_ARCHIVE_URL = `https://registry.npmjs.org/iwer/-/iwer-${IWER_VERSION}.tgz`;
const IWER_ARCHIVE_SHA256 = 'd3c15cccd69399923fb92d4c365f15bb5fa7fbeeda7d2b66621e7f0835845481';
const MATRIX_VERSION = '3.4.4';
const ESBUILD_VERSION = '0.25.12';

const toolDirectory = fileURLToPath(new URL('.', import.meta.url));
const vendorDirectory = path.resolve(toolDirectory, '../../src/vendor/iwer-webgpu');
const outputFile = path.join(vendorDirectory, 'iwer.mjs');

const legacyGraphics = /\b(?:XRWebGL\w*|WebGL(?:2)?RenderingContext|WebXRLayerPolyfill|P_WEBGL_LAYER|makeXRCompatible|(?:create|delete|bind|blit|check)Framebuffer\w*|framebuffer(?:Renderbuffer|Texture)\w*|(?:create|delete|bind)Renderbuffer\w*|renderbufferStorage\w*|clearColor|clearStencil|(?:COLOR|DEPTH|STENCIL)_BUFFER_BIT|webxr-layers-polyfill)\b|['"](?:experimental-)?webgl2?['"]/i;

/**
 * Empreinte SHA-256, en hexadécimal.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Reconstruction d'IWER
 */
function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Lit l'archive npm d'IWER (ou IWER_ARCHIVE) et vérifie son empreinte épinglée.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Reconstruction d'IWER
 */
async function readUpstreamArchive() {
  let archive;
  if (process.env.IWER_ARCHIVE) {
    archive = await readFile(process.env.IWER_ARCHIVE);
  } else {
    const response = await fetch(IWER_ARCHIVE_URL, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) {
      throw new Error(`Could not download IWER ${IWER_VERSION} (HTTP ${response.status}).`);
    }
    archive = Buffer.from(await response.arrayBuffer());
  }
  const actual = sha256(archive);
  if (actual !== IWER_ARCHIVE_SHA256) {
    throw new Error(`IWER archive SHA-256 ${actual} differs from ${IWER_ARCHIVE_SHA256}.`);
  }
  return archive;
}

/**
 * Arrête la reconstruction si une API graphique WebGL reste dans un module.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Reconstruction d'IWER
 */
function assertNoLegacyGraphics(name, contents) {
  const match = contents.match(legacyGraphics);
  if (match) {
    const line = contents.slice(0, match.index).split('\n').length;
    throw new Error(`Legacy graphics API ${match[0]} in ${name}:${line}.`);
  }
}

/**
 * Vérifie que la licence distribuée est celle du paquet épinglé.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Reconstruction d'IWER
 */
async function verifyLicense(upstreamFile, distributedName) {
  const original = await readFile(upstreamFile, 'utf8');
  const distributed = await readFile(path.join(vendorDirectory, distributedName), 'utf8');
  if (original.replaceAll('\r\n', '\n') !== distributed.replaceAll('\r\n', '\n')) {
    throw new Error(`${distributedName} differs from the license in its pinned package.`);
  }
}

/**
 * Installe esbuild et gl-matrix, épinglés, dans le dossier temporaire.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Reconstruction d'IWER
 */
async function installBuildDependencies(staging) {
  const dependencies = path.join(staging, 'build-dependencies');
  await mkdir(dependencies);
  await Promise.all(['package.json', 'package-lock.json'].map((file) => (
    copyFile(path.join(toolDirectory, file), path.join(dependencies, file))
  )));
  const args = ['ci', '--ignore-scripts', '--prefer-offline', '--include=dev', '--include=optional', '--no-audit', '--no-fund'];
  const [program, commandArgs] = process.platform === 'win32'
    ? ['cmd.exe', ['/d', '/c', 'npm.cmd', ...args]]
    : ['npm', args];
  execFileSync(program, commandArgs, { cwd: dependencies, stdio: 'inherit' });
  return dependencies;
}

/**
 * Extrait, corrige et compile IWER dans un dossier temporaire, puis contrôle le graphe et le résultat.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Reconstruction d'IWER
 */
async function bundleIn(staging) {
  const archiveFile = path.join(staging, 'iwer.tgz');
  await writeFile(archiveFile, await readUpstreamArchive());
  const dependencies = await installBuildDependencies(staging);
  const require = createRequire(path.join(dependencies, 'package.json'));
  const { build, stop, version: esbuildVersion } = require('esbuild');
  if (esbuildVersion !== ESBUILD_VERSION) {
    throw new Error(`Expected esbuild ${ESBUILD_VERSION}, received ${esbuildVersion}.`);
  }
  const glMatrixDirectory = path.join(dependencies, 'node_modules/gl-matrix');
  execFileSync('tar', ['-xzf', archiveFile, 'package/lib', 'package/LICENSE', 'package/package.json'], {
    cwd: staging,
    stdio: 'inherit',
  });

  const sourceDirectory = path.join(staging, 'package');
  const upstreamPackage = JSON.parse(await readFile(path.join(sourceDirectory, 'package.json'), 'utf8'));
  const matrixPackage = JSON.parse(await readFile(path.join(glMatrixDirectory, 'package.json'), 'utf8'));
  if (upstreamPackage.name !== 'iwer' || upstreamPackage.version !== IWER_VERSION || upstreamPackage.license !== 'MIT') {
    throw new Error('The extracted archive does not describe the pinned IWER package.');
  }
  if (matrixPackage.name !== 'gl-matrix' || matrixPackage.version !== MATRIX_VERSION || matrixPackage.license !== 'MIT') {
    throw new Error('The installed package does not describe the pinned gl-matrix package.');
  }
  await Promise.all([
    verifyLicense(path.join(sourceDirectory, 'LICENSE'), 'LICENSE-IWER.txt'),
    verifyLicense(path.join(glMatrixDirectory, 'LICENSE.md'), 'LICENSE-gl-matrix.txt'),
  ]);

  execFileSync('git', ['apply', '--whitespace=nowarn', path.join(toolDirectory, 'iwer-webgpu.patch')], {
    cwd: sourceDirectory,
    stdio: 'inherit',
  });
  await copyFile(path.join(toolDirectory, 'entry.mjs.in'), path.join(sourceDirectory, 'entry.mjs'));

  const matrixStaging = path.join(sourceDirectory, 'node_modules/gl-matrix');
  await mkdir(matrixStaging, { recursive: true });
  await Promise.all([
    cp(path.join(glMatrixDirectory, 'esm'), path.join(matrixStaging, 'esm'), { recursive: true }),
    copyFile(path.join(glMatrixDirectory, 'package.json'), path.join(matrixStaging, 'package.json')),
  ]);

  const result = await build({
    absWorkingDir: sourceDirectory,
    entryPoints: ['entry.mjs'],
    outfile: 'iwer.mjs',
    platform: 'browser',
    format: 'esm',
    target: 'es2022',
    bundle: true,
    write: false,
    metafile: true,
    legalComments: 'none',
    banner: {
      js: `/*! IWER ${IWER_VERSION} WebGPU derivative of ${IWER_REVISION}.
 * Copyright (c) Meta Platforms, Inc. and affiliates. MIT, see LICENSE-IWER.txt.
 * gl-matrix ${MATRIX_VERSION}: Copyright (c) 2015-2025, Brandon Jones, Colin MacKenzie IV. MIT, see LICENSE-gl-matrix.txt.
 * Generated by tools/iwer/build.mjs. */`,
    },
  }).finally(stop);

  const inputs = Object.keys(result.metafile.inputs);
  for (const input of inputs) {
    if (!/^(?:entry\.mjs$|lib\/|node_modules\/gl-matrix\/esm\/)/.test(input)) {
      throw new Error(`Unexpected module in the bundle: ${input}.`);
    }
    assertNoLegacyGraphics(input, await readFile(path.join(sourceDirectory, input), 'utf8'));
  }
  for (const output of Object.values(result.metafile.outputs)) {
    if (output.imports.some((entry) => entry.external)) {
      throw new Error('The IWER bundle must be self-contained.');
    }
  }
  const artifact = result.outputFiles[0];
  assertNoLegacyGraphics('iwer.mjs', artifact.text);
  return { bytes: artifact.contents, inputCount: inputs.length };
}

/**
 * Écrit le module reconstruit, ou le compare octet par octet avec --check.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Reconstruction d'IWER
 */
async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--check')) {
    throw new Error('Usage: node tools/iwer/build.mjs [--check]');
  }
  const staging = await mkdtemp(path.join(tmpdir(), 'football-iwer-'));
  let artifact;
  try {
    artifact = await bundleIn(staging);
    if (args[0] === '--check') {
      const committed = await readFile(outputFile);
      if (!committed.equals(artifact.bytes)) {
        throw new Error('The checked-in iwer.mjs differs from the rebuilt bundle.');
      }
    } else {
      await writeFile(outputFile, artifact.bytes);
    }
  } finally {
    await rm(staging, { recursive: true, force: true, maxRetries: 5 });
  }
  console.log(`IWER ${IWER_VERSION} (${artifact.inputCount} source modules), SHA-256 ${sha256(artifact.bytes)}`);
}

await main();
