/**
 * Audit strict du site préparé (tests/prepare-pages.mjs) : arbre syntaxique de tout le JavaScript livré, cartes d'import, empreintes, licences et coquille hors ligne.
 * Un seul constat donne un code de sortie non nul ; il n'y a pas de mode permissif.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§3 et §4).
 */
import { execFileSync } from 'node:child_process';
import { copyFile, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditAst, sha256, traverse } from './audit.mjs';

const tools = fileURLToPath(new URL('.', import.meta.url));
const repository = path.resolve(tools, '../..');
const siteBase = new URL('https://pages.invalid/footballsimulator/');
const three = 'vendor/three-r187-webgpu/';
const iwer = ['src', 'vendor', 'iwer-webgpu', ''].join('/');
const iwerModule = `${iwer}iwer.mjs`;
const iwerSha256 = 'a4d24899a914fa4fa42bb3724fe539023ce90b95f244fa269aa9e9c3de42ce89';
const legacyModule = './webgl-test-mode.mjs';
const pageEntrypoints = new Map([
  ['index.html', './src/main.mjs'],
  ['visualizer.html', './src/visualizer/visualizer-main.mjs'],
]);
const webgl = /^(?:experimental-)?webgl2?$/i;
const backendBinding = /^(?:WebGL(?:\d*RenderingContext|Renderer|Backend|Capabilities)|XRWebGL\w*|GLSLNode(?:Builder|Parser))$/;
const graphicsCall = /^(?:makeXRCompatible|createShader|compileShader|linkProgram|drawArrays(?:Instanced)?|drawElements(?:Instanced)?|(?:create|bind|blit)Framebuffer\w*|(?:create|bind)Renderbuffer)$/;
const stock = ['src', 'vendor', 'three-r187', ''].join('/');

/**
 * Fichiers réguliers du paquet, relatifs à sa racine ; toute autre entrée est refusée.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Audit du site préparé
 */
async function listFiles(root, folder = '') {
  const result = [];
  for (const entry of await readdir(path.join(root, folder), { withFileTypes: true })) {
    const relative = path.posix.join(folder, entry.name);
    if (entry.isDirectory()) result.push(...await listFiles(root, relative));
    else if (entry.isFile()) result.push(relative);
    else throw new Error(`Unexpected non-regular package entry: ${relative}`);
  }
  return result.sort();
}

/**
 * Nom d'un identifiant, d'une clé ou d'un accès membre.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Audit du site préparé
 */
function nameOf(node) {
  return node?.type === 'MemberExpression'
    ? node.computed ? node.property.value : node.property.name
    : node?.name ?? node?.value;
}

/**
 * Chemin dans le paquet d'un module demandé, par la carte d'import ou une adresse, sans sortir du sous-chemin.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Audit du site préparé
 */
function packagePath(specifier, importer, imports = {}) {
  let base = new URL(importer, siteBase);
  if (!/^(?:\.{1,2}\/|\/|[a-z][a-z\d+.-]*:)/i.test(specifier)) {
    const prefix = Object.keys(imports).filter((key) => key.endsWith('/') && specifier.startsWith(key))
      .sort((a, b) => b.length - a.length)[0];
    specifier = imports[specifier] ?? (prefix ? imports[prefix] + specifier.slice(prefix.length) : null);
    if (specifier === null) throw new Error('No import-map entry');
    base = siteBase;
  }
  const address = new URL(specifier, base);
  if (address.origin !== siteBase.origin || !address.pathname.startsWith(siteBase.pathname)) {
    throw new Error('URL leaves the deployed subpath');
  }
  return decodeURIComponent(address.pathname.slice(siteBase.pathname.length)) || 'index.html';
}

/**
 * Relève les imports, la coquille et les constats de conformité d'un script.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Audit du site préparé
 */
function inspectCode(source, file, parse, finding, sourceType = 'module') {
  const dependencies = [];
  const shell = [];
  const line = (node) => source.slice(0, node.start).split('\n').length;
  const report = (node, rule, detail) => finding(file, rule, detail, line(node));
  const program = parse(source, { ecmaVersion: 'latest', sourceType });
  traverse(program, (node) => {
    if (node.type === 'ImportExpression' || /^(?:ImportDeclaration|ExportNamedDeclaration|ExportAllDeclaration)$/.test(node.type)) {
      if (node.source?.type === 'Literal' && typeof node.source.value === 'string') {
        const dependency = node.source.value;
        dependencies.push({ specifier: dependency, line: line(node) });
        if (dependency.endsWith(legacyModule) || dependency.endsWith('/webgl-test-mode.mjs')) {
          report(node, 'legacy import', dependency);
        }
      } else if (node.type === 'ImportExpression') {
        report(node, 'unresolved executable import', 'Dynamic import has no literal module URL');
      }
    }
    if (file === 'sw.mjs' && node.type === 'VariableDeclarator' && node.id.name === 'APP_SHELL') {
      if (node.init?.type !== 'ArrayExpression' || node.init.elements.some((entry) => typeof entry?.value !== 'string')) {
        report(node, 'service worker shell', 'APP_SHELL must contain auditable literal paths');
      } else {
        shell.push(...node.init.elements.map(({ value }) => value));
      }
    }
    if (node.type === 'Identifier') {
      if (backendBinding.test(node.name)) report(node, 'WebGL binding', node.name);
      if (/^(?:WEBGL|WEBGL_TEST|WEBGL_TEST_PARAMETER|legacyRenderer)$/.test(node.name)) {
        report(node, 'legacy mode', node.name);
      }
      if (node.name === 'isWebGLBackend') report(node, 'legacy backend probe', node.name);
    }
    if (node.type === 'MemberExpression' && node.computed && typeof node.property.value === 'string') {
      if (backendBinding.test(node.property.value)) report(node, 'WebGL binding', node.property.value);
      if (node.property.value === 'isWebGLBackend') report(node, 'legacy backend probe', node.property.value);
    }
    const string = node.type === 'Literal' ? node.value : node.type === 'TemplateElement' ? node.value.cooked : null;
    if (typeof string === 'string') {
      if (/^(?:webgl(?:-test)?|supported-webgl-test|no-webgl)$/i.test(string)) report(node, 'legacy mode', string);
      if (string === 'XRWebGLLayer') report(node, 'legacy XR layer label', string);
      if (/(?:https?:)?\/\/[^\s]*\b(?:cdn\.|unpkg\.|esm\.sh|jsdelivr|skypack)[^\s]*iwer\b/i.test(string)) {
        report(node, 'IWER CDN URL', string);
      }
    }
    if (node.type === 'Property' || node.type === 'AssignmentExpression') {
      const key = nameOf(node.type === 'Property' ? node.key : node.left);
      const value = node.type === 'Property' ? node.value : node.right;
      if (key === 'forceWebGL' && value.value !== false) report(node, 'forceWebGL', 'Legacy renderer requested');
      if (/^_?getFallback$/.test(key)) report(node, 'runtime renderer fallback', key);
    }
    if (node.type !== 'CallExpression' && node.type !== 'NewExpression') return;
    const callee = nameOf(node.callee);
    if (callee === 'getContext' && node.arguments.length) {
      const context = node.arguments[0].value;
      if (webgl.test(context)) report(node, 'WebGL canvas context', context);
      else if (context !== '2d' && context !== 'webgpu') report(node, 'unverified canvas context', context ?? 'non-literal type');
    }
    if (graphicsCall.test(callee) || (callee === 'createProgram' && node.arguments.length === 0)) {
      report(node, 'WebGL graphics API', callee);
    }
    if (/^createElement(?:NS)?$/.test(callee) && /^script$/i.test(node.arguments.at(-1)?.value)) {
      report(node, 'unresolved script loader', 'DOM-created script element');
    }
    if (callee === 'importScripts' || callee === 'Worker' || callee === 'SharedWorker') {
      const args = callee === 'importScripts' ? node.arguments : node.arguments.slice(0, 1);
      for (const arg of args) {
        if (arg.type !== 'Literal' || typeof arg.value !== 'string') {
          report(node, 'unresolved script loader', callee);
        } else {
          dependencies.push({ specifier: arg.value.startsWith('.') || /^(?:\/|[a-z]+:)/i.test(arg.value) ? arg.value : `./${arg.value}`, line: line(node) });
        }
      }
    }
  });
  return { dependencies, shell };
}

const requiredMap = {
  three: `./${three}three.mjs`,
  'three/webgpu': `./${three}three.mjs`,
  'three/tsl': `./${three}three.tsl.mjs`,
  'three/addons/': `./${three}addons/`,
  'three/addons/controls/OrbitControls.js': `./${three}addons/controls/OrbitControls.mjs`,
};

/**
 * Valeur d'un attribut d'une balise HTML.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Audit du site préparé
 */
function scriptLocation(attrs, key) {
  return attrs.match(new RegExp(`\\b${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find((value) => value !== undefined);
}

/**
 * Vérifie la carte d'import d'une page et relève ses points d'entrée.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Audit du site préparé
 */
function packageHtml(source, file, parse, finding) {
  const entrypoints = [];
  const inlineDependencies = [];
  let imports;
  const html = source.replace(/<!--[\s\S]*?-->/g, '');
  for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const type = scriptLocation(attrs, 'type');
    const src = scriptLocation(attrs, 'src');
    if (type === 'importmap') {
      try {
        if (imports || src !== undefined) throw new Error('Expected one inline import map');
        const map = JSON.parse(body);
        imports = map.imports;
        if (!imports || map.scopes || Object.keys(imports).length !== Object.keys(requiredMap).length ||
            Object.entries(requiredMap).some(([key, uri]) => imports[key] !== uri)) {
          throw new Error('Expected the canonical WebGPU Three.js import map');
        }
      } catch (error) {
        finding(file, 'invalid import map', error.message);
      }
    } else if (src !== undefined) {
      entrypoints.push(src.startsWith('.') || /^(?:\/|[a-z]+:)/i.test(src) ? src : `./${src}`);
    } else if (type === undefined || /^(?:module|text\/javascript|application\/javascript)$/.test(type)) {
      const sourceType = type === 'module' ? 'module' : 'script';
      inlineDependencies.push(...inspectCode(body, `${file} (inline script)`, parse, finding, sourceType).dependencies);
    }
  }
  for (const [, attrs] of html.matchAll(/<link\b([^>]*)>/gi)) {
    if (scriptLocation(attrs, 'rel')?.split(/\s+/).includes('modulepreload')) {
      const href = scriptLocation(attrs, 'href');
      if (href) entrypoints.push(href.startsWith('.') || /^(?:\/|[a-z]+:)/i.test(href) ? href : `./${href}`);
    }
  }
  if (pageEntrypoints.has(file) && (!imports || !entrypoints.includes(pageEntrypoints.get(file)))) {
    finding(file, 'missing browser entrypoint', `Expected the import map and ${pageEntrypoints.get(file)}`);
  }
  return { imports, entrypoints, inlineDependencies };
}

/**
 * Audite le paquet entier et renvoie le rapport : inventaire, graphes, empreintes et constats.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Audit du site préparé
 */
async function auditPages(root, parse) {
  const packaged = await listFiles(root);
  const files = new Set(packaged);
  const javascript = packaged.filter((file) => /\.[cm]?js$/i.test(file));
  const findings = new Map();
  const finding = (file, rule, detail, line) => {
    const entry = { file, ...(line ? { line } : {}), rule, detail };
    findings.set(JSON.stringify(entry), entry);
  };
  const modules = new Map();
  const canvases = { '2d': 0, webgpu: 0 };
  const manifestFile = `${three}build-info.json`;
  const reference = await readFile(path.join(repository, manifestFile));
  const manifest = JSON.parse(reference);
  const vendorFiles = new Map(Object.entries(manifest.artifacts).map(([file, artifact]) => [`${three}${file}`, artifact.sha256]));
  vendorFiles.set(iwerModule, iwerSha256);

  for (const file of [...pageEntrypoints.keys(), 'sw.js', 'sw.mjs']) {
    if (!files.has(file)) finding(file, 'missing package entrypoint', 'Application page or service worker entrypoint');
  }
  for (const file of packaged) {
    if (/^(?:analysis|tools)\//.test(file) || file.startsWith(stock) ||
        /(?:^|\/)(?:\.(?:git|env|venv)(?:\/|\.|$)|(?:tests|fixtures|node_modules)\/|[^/]+\.(?:tgz|zip|tar(?:\.gz)?|7z|safetensors|onnx|pt|pth|tflite|weights|py|pem|key)$)/i.test(file)) {
      finding(file, 'excluded package path', 'Legacy vendor, build input, fixture, private file, or local analysis asset');
    }
  }

  for (const [file, digest] of vendorFiles) {
    if (!files.has(file)) finding(file, 'missing vendor artifact', digest);
  }
  for (const licensed of [`${three}LICENSE`, `${three}LICENSE-earcut`, `${iwer}LICENSE-IWER.txt`, `${iwer}LICENSE-gl-matrix.txt`,
    'ATTRIBUTION.md', 'THIRD_PARTY_NOTICES.md', 'LICENSES/MIT.txt', 'LICENSES/ISC.txt', manifestFile]) {
    if (!files.has(licensed)) {
      finding(licensed, 'missing attribution or provenance', 'Expected redistribution notice or build manifest');
    } else {
      const shipped = await readFile(path.join(root, licensed));
      const source = await readFile(path.join(repository, licensed));
      if (!shipped.equals(source)) finding(licensed, 'attribution or provenance mismatch', 'Packaged bytes differ from source');
    }
  }

  for (const file of javascript) {
    const bytes = await readFile(path.join(root, file));
    const fingerprint = vendorFiles.get(file);
    if (fingerprint) {
      if (sha256(bytes) !== fingerprint) finding(file, 'vendor integrity mismatch', fingerprint);
      try {
        auditAst(bytes.toString(), file, parse, canvases);
      } catch (error) {
        finding(file, 'vendor renderer audit', error.message);
      }
    } else if (file.startsWith('src/vendor/') || file.startsWith(three) || !(file.startsWith('src/') || /^sw\.m?js$/.test(file))) {
      finding(file, 'undeclared executable', 'No vendor manifest or first-party application path');
    }
    try {
      modules.set(file, inspectCode(bytes.toString(), file, parse, finding, file === 'sw.js' ? 'script' : 'module'));
    } catch (error) {
      finding(file, 'JavaScript parse error', error.message);
    }
  }

  const resolve = (specifier, importer, imports, line, moduleOnly = true) => {
    let target;
    try {
      target = packagePath(specifier, importer, imports);
      if (!files.has(target)) throw new Error(`Missing package file ${target}`);
      if (moduleOnly && !modules.has(target)) throw new Error(`Target is not an audited JavaScript module: ${target}`);
    } catch (error) {
      finding(importer, 'unresolved package path', `${specifier} — ${error.message}`, line);
      return null;
    }
    return target;
  };
  const browserGraphs = {};
  for (const file of packaged.filter((name) => name.endsWith('.html'))) {
    try {
      const { imports, entrypoints, inlineDependencies } = packageHtml(await readFile(path.join(root, file), 'utf8'), file, parse, finding);
      const queue = [...entrypoints, ...inlineDependencies.map(({ specifier }) => specifier)]
        .map((specifier) => resolve(specifier, file, imports)).filter(Boolean);
      const visited = new Set(queue);
      let edges = 0;
      for (const current of queue) {
        for (const { specifier, line } of modules.get(current)?.dependencies ?? []) {
          const child = resolve(specifier, current, imports, line);
          edges += 1;
          if (child && !visited.has(child)) {
            visited.add(child);
            queue.push(child);
          }
        }
      }
      browserGraphs[file] = { reachableModules: visited.size, edges };
    } catch (error) {
      finding(file, 'HTML script audit error', error.message);
    }
  }
  // Detached modules and the migration script are audited too, even if neither HTML page imports them.
  for (const [file, { dependencies }] of modules) {
    for (const { specifier, line } of dependencies) resolve(specifier, file, requiredMap, line);
  }

  const shell = new Set((modules.get('sw.mjs')?.shell ?? []).map((specifier) => resolve(specifier, 'sw.mjs', {}, undefined, false)));
  for (const file of [...vendorFiles.keys(), ['src', 'ar', 'dev-xr-emulation.mjs'].join('/')]) {
    if (!shell.has(file)) finding(file, 'missing from service worker shell', 'Required local WebGPU runtime');
  }

  const violations = [...findings.values()];
  return {
    basePath: siteBase.pathname,
    compliant: violations.length === 0,
    javascriptFiles: javascript,
    browserGraphs,
    serviceWorkerShellFiles: shell.size,
    vendor: { verifiedArtifacts: vendorFiles.size, canvasContextCalls: canvases },
    forbiddenPaths: [...new Set(violations.map(({ file }) => file))].sort(),
    findings: violations,
  };
}

const [directory, ...extra] = process.argv.slice(2);
if (!directory || extra.length) {
  throw new Error('Usage: node tools/three-webgpu/audit-pages.mjs <packaged-directory>');
}

const scratch = await mkdtemp(path.join(tmpdir(), 'football-pages-audit-'));
try {
  await Promise.all(['package.json', 'package-lock.json'].map((file) => copyFile(path.join(tools, file), path.join(scratch, file))));
  const args = ['ci', '--ignore-scripts', '--prefer-offline', '--include=dev', '--omit=optional', '--no-audit', '--no-fund'];
  const [program, commandArgs] = process.platform === 'win32'
    ? ['cmd.exe', ['/d', '/c', 'npm.cmd', ...args]]
    : ['npm', args];
  execFileSync(program, commandArgs, { cwd: scratch, stdio: ['ignore', 'ignore', 'inherit'] });
  const { parse } = createRequire(path.join(scratch, 'package.json'))('acorn');
  const audit = await auditPages(path.resolve(directory), parse);
  console.log(JSON.stringify(audit, null, 2));
  if (!audit.compliant) process.exitCode = 1;
} finally {
  await rm(scratch, { recursive: true, force: true });
}
