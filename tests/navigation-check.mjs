/**
 * Contrôle de la navigation du dépôt : liens Markdown et HTML, chemins cités dans les documents et
 * les commentaires, anciens noms .js, et accès en trois clics depuis le README.
 *
 * Usage : node tests/navigation-check.mjs (liste les problèmes, code de sortie 1 s'il y en a). Le
 * même contrôle est un test unitaire (tests/unit/navigation.test.mjs), lancé par la CI.
 *
 * Règles :
 * 1. Lien relatif d'un fichier .md ou .html suivi par Git : la cible existe ; une ancre #… vers un
 *    document Markdown correspond à un titre de ce document (identifiants à la manière de GitHub).
 * 2. Lien https://github.com/bilelkhlif/footballsimulator/(blob|tree)/main/… : le chemin existe.
 * 3. Chemin cité dans un texte (src/…, styles/…, tests/…, docs/…, assets/…, analysis/…) : il existe,
 *    depuis la racine ou depuis le dossier du fichier ; une ligne qui le dit « historique » peut citer
 *    un chemin disparu, et un bloc Markdown encadré par <!-- chemins hors dépôt --> et
 *    <!-- fin des chemins hors dépôt --> des chemins qui ne sont pas ceux du dépôt (croquis de
 *    l'enseignant, par exemple).
 * 4. Ancien nom src/….js d'un module devenu .mjs : refusé, sauf dans un document historique déclaré
 *    ci-dessous, dans un bloc Markdown encadré par <!-- noms historiques --> et
 *    <!-- fin des noms historiques -->, ou sur une ligne qui le dit (« nom historique »).
 * 5. Trois clics : le README mène au guide du code, qui mène à chaque module de src/ (hors vendor).
 *
 * Exceptions déclarées : docs/archives/ (revues archivées, chemins de l'époque) et les modules
 * d'analyse dont l'empreinte est publiée dans les manifestes des démonstrations (FROZEN) : leur texte
 * ne change qu'avec une nouvelle analyse, sinon la provenance des démonstrations serait rompue.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Racine du dépôt. */
const ROOT = fileURLToPath(new URL('../', import.meta.url));

/** Dépôt GitHub dont les liens absolus sont contrôlés. */
const GITHUB = 'https://github.com/bilelkhlif/footballsimulator/';

/** Documents historiques : ils gardent les noms de fichiers de leur époque (src/….js). */
export const HISTORICAL = new Set([
  'ATTRIBUTION.md',
  'docs/academic/sprint-1.md', 'docs/academic/sprint-2.md', 'docs/academic/sprint-3.md',
  'docs/academic/sprint-4.md', 'docs/academic/sprint-5.md', 'docs/academic/sprint-6.md',
  'docs/academic/conformite.md', 'docs/academic/rapport-final.md', 'docs/architecture/migration-mjs.md',
]);

/** Modules d'analyse à empreinte publiée : leur texte est figé jusqu'à la prochaine analyse publiée. */
export const FROZEN = new Set(['incremental_pipeline', 'pipeline', 'tracking', 'teams', 'streaming_teams', 'calibration',
  'detection', 'contract', 'chunk_storage', 'identity', 'reference_calibration']
  .map((name) => `analysis/football_analysis/${name}.py`));

/** Fichiers jamais contrôlés : bibliothèques tierces, données, revues archivées. */
const IGNORED = [/^src\/vendor\//, /^vendor\/three-r187-webgpu\/.*\.mjs$/, /^demo\/matches\//, /^tests\/fixtures\//, /^LICENSES\//, /^docs\/archives\//,
  /^analysis\/data\//, /^docs\/academic\/etat-de-l-art\/.*\.(tex|bib)$/];

/** Fichiers texte lus. */
const TEXT = /\.(md|html|mjs|js|css|py|json|toml|ya?ml)$/;

/** Chemin cité dans un texte, avec une extension (les dossiers se citent avec « / » final). */
const MENTION = /(?<![\w./@-])((?:src|styles|tests|docs|assets|analysis\/(?:football_analysis|tests|validation))\/[\w./-]*?(?:[\w-]+\.(?:mjs|js|css|md|py|json|html|svg|png|jpg|tex|pdf)|\/))(?![\w/-])/g;

/** Lien Markdown ou attribut HTML. */
const LINK = /(?:\]\(\s*<?|\b(?:src|href)=["'])([^)\s"'>]+)/g;

/**
 * Fichiers suivis par Git, chemins à barres obliques.
 * @returns {string[]}
 * @responsable Bilel Khlif
 * @date 2026-11-29
 * @role Navigation du dépôt — inventaire des fichiers
 */
export function trackedFiles() {
  return execFileSync('git', ['-C', ROOT, 'ls-files', '-co', '--exclude-standard'], { encoding: 'utf8', maxBuffer: 64 << 20 })
    .split('\n').filter(Boolean).filter((file) => existsSync(path.join(ROOT, file)));
}

/**
 * Identifiant d'ancre d'un titre Markdown, comme GitHub : minuscules, ponctuation retirée, espaces
 * en tirets ; les lettres accentuées sont gardées.
 * @param {string} heading texte du titre
 * @returns {string}
 * @responsable Bilel Khlif
 * @date 2026-11-29
 * @role Navigation du dépôt — ancres des titres
 */
export function slug(heading) {
  return heading.trim().toLowerCase()
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[`*_~[\]()]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s/g, '-');
}

/**
 * Ancres d'un document Markdown, doublons numérotés comme sur GitHub (titre, titre-1…).
 * @param {string} text contenu du document
 * @returns {Set<string>}
 * @responsable Bilel Khlif
 * @date 2026-11-29
 * @role Navigation du dépôt — ancres des titres
 */
export function anchorsOf(text) {
  const anchors = new Set();
  const seen = new Map();
  let fence = false;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const heading = !fence && line.match(/^#{1,6}\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const base = slug(heading[1]);
      const count = seen.get(base) ?? 0;
      anchors.add(count ? `${base}-${count}` : base);
      seen.set(base, count + 1);
    }
    for (const match of line.matchAll(/<a\s+(?:name|id)=["']([^"']+)["']/g)) anchors.add(match[1]);
  }
  return anchors;
}

/**
 * Problèmes de navigation du dépôt, chacun sous la forme « fichier : description ».
 * @returns {string[]}
 * @responsable Bilel Khlif
 * @date 2026-11-29
 * @role Navigation du dépôt — contrôle complet
 */
export function navigationProblems() {
  const files = trackedFiles();
  const existing = new Set(files);
  const directories = new Set(files.flatMap((file) => file.split('/').slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join('/'))));
  const exists = (target) => ['', '.'].includes(target.replace(/\/$/, '')) || existing.has(target)
    || directories.has(target.replace(/\/$/, ''));
  const anchorCache = new Map();
  const anchors = (file) => {
    if (!anchorCache.has(file)) anchorCache.set(file, anchorsOf(readFileSync(path.join(ROOT, file), 'utf8')));
    return anchorCache.get(file);
  };
  const problems = [];
  for (const file of files.filter((name) => TEXT.test(name) && !IGNORED.some((rule) => rule.test(name)))) {
    const text = readFileSync(path.join(ROOT, file), 'utf8');
    const markup = /\.(md|html)$/.test(file);
    if (markup) {
      // Les exemples de code (blocs et `code`) montrent du HTML ou des chemins : ce ne sont pas des liens.
      const prose = file.endsWith('.md') ? text.replace(/^(```|~~~)[\s\S]*?^\1/gm, '').replace(/`[^`\n]*`/g, '') : text;
      for (const [, raw] of prose.matchAll(LINK)) {
        if (raw.startsWith(GITHUB)) {
          const match = raw.match(/^https:\/\/github\.com\/bilelkhlif\/footballsimulator\/(?:blob|tree)\/main\/([^#?]+)/);
          if (match && !exists(decodeURIComponent(match[1]))) problems.push(`${file} : lien GitHub vers un chemin absent, ${match[1]}`);
          continue;
        }
        if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('/') || raw.startsWith('{') || raw.includes('${')) continue;
        const [target, anchor] = raw.split('#');
        if (!target) {
          if (anchor && file.endsWith('.md') && !anchors(file).has(decodeURIComponent(anchor))) problems.push(`${file} : ancre absente, #${anchor}`);
          continue;
        }
        const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), decodeURIComponent(target.split('?')[0])));
        if (!exists(resolved)) {
          problems.push(`${file} : lien vers un fichier absent, ${target}`);
        } else if (anchor && resolved.endsWith('.md') && !anchors(resolved).has(decodeURIComponent(anchor))) {
          problems.push(`${file} : ancre absente dans ${resolved}, #${anchor}`);
        }
      }
    }
    if (FROZEN.has(file)) continue;
    // Un chemin cité se lit depuis la racine, ou depuis le dossier du fichier (analysis/README.md).
    const found = (mention) => exists(mention) || exists(path.posix.normalize(path.posix.join(path.posix.dirname(file), mention)));
    let historicalBlock = false;
    let outsideBlock = false;
    for (const line of text.split('\n')) {
      if (line.includes('<!-- noms historiques -->')) historicalBlock = true;
      if (line.includes('<!-- fin des noms historiques -->')) historicalBlock = false;
      if (line.includes('<!-- chemins hors dépôt -->')) outsideBlock = true;
      if (line.includes('<!-- fin des chemins hors dépôt -->')) outsideBlock = false;
      if (outsideBlock) continue;
      for (const [, mention] of line.matchAll(MENTION)) {
        if (mention.includes('*') || mention.includes('<')) continue;
        if (/^src\/[\w/-]+\.js$/.test(mention) && !mention.startsWith('src/vendor/')) {
          if (!HISTORICAL.has(file) && !historicalBlock && !/nom historique/i.test(line)) {
            problems.push(`${file} : ancien nom .js, ${mention} (le module est en .mjs)`);
          }
          continue;
        }
        if ((HISTORICAL.has(file) || /historique/i.test(line)) && !found(mention)) continue;
        if (!found(mention)) problems.push(`${file} : chemin cité absent, ${mention}`);
      }
    }
  }
  // Trois clics : README → guide du code → chaque module.
  const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  if (!readme.includes('](docs/guide-du-code.md')) problems.push('README.md : pas de lien vers docs/guide-du-code.md');
  const guide = existsSync(path.join(ROOT, 'docs/guide-du-code.md')) ? readFileSync(path.join(ROOT, 'docs/guide-du-code.md'), 'utf8') : '';
  for (const module of files.filter((name) => /^src\/(?!vendor\/).+\.mjs$/.test(name))) {
    if (!guide.includes(`](../${module})`)) problems.push(`docs/guide-du-code.md : pas de lien vers ${module}`);
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = navigationProblems();
  for (const problem of problems) console.log(problem);
  console.log(problems.length ? `${problems.length} problème(s) de navigation.` : 'Navigation du dépôt : aucun problème.');
  process.exitCode = problems.length ? 1 : 0;
}
