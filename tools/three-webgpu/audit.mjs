/**
 * Contrôles de la distribution three.js : graphe des modules, arbre syntaxique du JavaScript produit et exports utilisés par l'application.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§3 et §4).
 */
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const expectedEntries = {
  three: 'three.mjs',
  'three/webgpu': 'three.mjs',
  'three/tsl': 'three.tsl.mjs',
  'three/addons/controls/OrbitControls.js': 'addons/controls/OrbitControls.mjs',
};

const forbiddenModule = /(?:^|\/)(?:webgl|webgl-fallback|webxr)(?:\/|$)|(?:^|\/)(?:Three|WebGL\w+|GLSL(?:NodeBuilder|NodeParser))\.js$/i;
const forbiddenBinding = /^(?:WebGL(?:\d*RenderingContext|Renderer|Backend|Capabilities)|XRWebGL\w*|GLSLNode(?:Builder|Parser)|_?getFallback|isWebGL(?:Backend|Renderer))$/;
const forbiddenCall = /^(?:makeXRCompatible|clientWaitSync|createShader|shaderSource|compileShader|linkProgram|useProgram|drawArrays(?:Instanced)?|drawElements(?:Instanced)?|(?:bind|blit|check|create|delete|invalidate)Framebuffer\w*|(?:bind|create|delete)Renderbuffer|framebuffer(?:Renderbuffer|Texture)\w*|renderbufferStorage\w*)$/;
const forbiddenShaderBuiltin = /\bgl_(?:FragColor|FragCoord|PointCoord|ViewID_OVR|Position|VertexID|InstanceID|FragDepth)\b/;

/**
 * Empreinte SHA-256, en hexadécimal.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Audit de three.js
 */
export function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Visite chaque nœud d'un arbre syntaxique.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Audit de three.js
 */
export function traverse(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const child of Object.values(node)) {
    if (Array.isArray(child)) {
      for (const item of child) traverse(item, visit);
    } else {
      traverse(child, visit);
    }
  }
}

/**
 * Nom de la propriété d'un accès membre, s'il est statique.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Audit de three.js
 */
function memberName(node) {
  return node.computed ? node.property.value : node.property.name;
}

/**
 * Refuse dans un module tout nom, appel, contexte ou shader propre à WebGL, et tout import dynamique.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Audit de three.js
 */
export function auditAst(source, file, parse, contextCalls) {
  function fail(node, reason) {
    const line = source.slice(0, node.start).split('\n').length;
    throw new Error(`${file}:${line}: ${reason}`);
  }
  traverse(parse(source, { ecmaVersion: 'latest', sourceType: 'module' }), (node) => {
    if (node.type === 'Identifier' && forbiddenBinding.test(node.name)) {
      fail(node, `Forbidden renderer binding ${node.name}`);
    }
    if (node.type === 'ImportExpression') {
      fail(node, 'Dynamic runtime import');
    }
    const text = node.type === 'Literal' ? node.value : node.type === 'TemplateElement' ? node.value.cooked : null;
    if (typeof text === 'string' && forbiddenShaderBuiltin.test(text)) {
      fail(node, 'GLSL-only shader builtin in an emitted string');
    }
    if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression') return;
    const method = memberName(node.callee);
    // Three.js's common Pipelines API passes a programmable stage to createProgram.
    // WebGLRenderingContext.createProgram() creates an empty program with no arguments.
    if (forbiddenCall.test(method) || (method === 'createProgram' && node.arguments.length === 0)) {
      fail(node, `Forbidden graphics call ${method}`);
    }
    // Zero-argument calls read existing Three.js audio, renderer or node-builder state.
    if (method === 'getContext' && node.arguments.length) {
      const context = node.arguments[0].value;
      if (context !== '2d' && context !== 'webgpu') {
        fail(node, `Unapproved canvas context ${context ?? '(dynamic)'}`);
      }
      contextCalls[context] += 1;
    }
  });
}

/**
 * Relève les exports de three.js que le code de l'application importe ou utilise.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Audit de three.js
 */
async function appExports(directory, parse) {
  const required = Object.fromEntries(Object.keys(expectedEntries).map((key) => [key, new Set()]));
  async function inspect(folder) {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory() && entry.name !== 'vendor') await inspect(file);
      if (!entry.isFile() || !file.endsWith('.mjs')) continue;
      const program = parse(await readFile(file, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' });
      const namespaces = new Map();
      for (const statement of program.body.filter(({ type }) => type === 'ImportDeclaration')) {
        const specifier = statement.source.value;
        if (!specifier.startsWith('three')) continue;
        if (!Object.hasOwn(required, specifier)) throw new Error(`Unmapped Three.js import: ${specifier} in ${file}`);
        for (const imported of statement.specifiers) {
          if (imported.type === 'ImportNamespaceSpecifier') namespaces.set(imported.local.name, specifier);
          if (imported.type === 'ImportSpecifier') required[specifier].add(imported.imported.name);
          if (imported.type === 'ImportDefaultSpecifier') required[specifier].add('default');
        }
      }
      if (namespaces.size === 0) continue;
      traverse(program, (node) => {
        if (node.type !== 'MemberExpression' || !namespaces.has(node.object.name)) return;
        const member = memberName(node);
        if (typeof member !== 'string') throw new Error(`Dynamic Three.js property in ${file}`);
        required[namespaces.get(node.object.name)].add(member);
      });
    }
  }
  await inspect(directory);
  return Object.fromEntries(Object.entries(required).map(([key, names]) => [key, [...names].sort()]));
}

/**
 * Vérifie les modules sources, les liens, les exports et les octets de la distribution produite.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Audit de three.js
 */
export async function auditBuild({ metafile, artifacts, parse, appDirectory }) {
  const inputs = Object.entries(metafile.inputs).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  let edges = 0;
  for (const [file, { imports }] of inputs) {
    // This controller only manages WebXR input, poses and events for both renderers.
    const sharedController = file === path.posix.join('src', 'renderers', 'webxr', 'WebXRController.js');
    if (!/^(?:src\/.+\.js|examples\/jsm\/controls\/OrbitControls\.js)$/.test(file) ||
        (!sharedController && forbiddenModule.test(file))) {
      throw new Error(`Unexpected source module in renderer graph: ${file}`);
    }
    for (const edge of imports) {
      if (edge.external || !Object.hasOwn(metafile.inputs, edge.path)) {
        throw new Error(`Unresolved renderer dependency: ${file} → ${edge.path}`);
      }
      edges += 1;
    }
  }
  const requiredExports = await appExports(appDirectory, parse);
  const contextCalls = { '2d': 0, webgpu: 0 };
  const outputAudit = {};
  for (const [file, artifact] of artifacts) {
    const output = metafile.outputs[`dist/${file}`];
    if (!output || output.imports.some((edge) => edge.external || !Object.hasOwn(metafile.outputs, edge.path))) {
      throw new Error(`Unresolved runtime dependency in ${file}`);
    }
    auditAst(artifact.text, file, parse, contextCalls);
    outputAudit[file] = { bytes: artifact.contents.byteLength, sha256: sha256(artifact.contents) };
  }
  for (const [specifier, names] of Object.entries(requiredExports)) {
    const entry = metafile.outputs[`dist/${expectedEntries[specifier]}`];
    const missing = names.filter((name) => !entry?.exports.includes(name));
    if (missing.length) throw new Error(`Missing exports from ${specifier}: ${missing.join(', ')}`);
  }
  if (contextCalls.webgpu === 0) throw new Error('Expected a WebGPU canvas context call.');
  return {
    upstreamModules: inputs.length,
    dependencyEdges: edges,
    graphSha256: sha256(JSON.stringify(inputs.map(([name, { imports }]) => [name, imports.map(({ path }) => path)]))),
    canvasContextCalls: contextCalls,
    requiredExports,
    artifacts: outputAudit,
  };
}
