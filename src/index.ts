#!/usr/bin/env node
import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';

interface Options {
  all: boolean;
  source: string | null;
  path: string;
  format: 'png' | 'svg' | string;
  help?: boolean;
  json?: boolean;
  clean?: boolean;
  cleanFirst?: boolean;
  quiet?: boolean;
}

function renderUsingAPI(file: string, opts: Options): Promise<boolean> {
  return new Promise(async (resolve) => {
    try {
      const raw = await fs.promises.readFile(file, 'utf8');
      const encoded = encodeURIComponent(raw);
      const url = `https://plantumlgen.pythonanywhere.com/generate_uml?uml_text=${encoded}${opts.format ? `&format=${encodeURIComponent(opts.format)}` : ''}`;
      const base = path.basename(file).replace(/\.(puml|uml)$/i, `.${opts.format}`);
      const out = path.join(opts.path, base);
      const req = https.get(url, (res) => {
        if ((res.statusCode || 0) !== 200) {
          console.error('ERROR:', file, String(res.statusCode));
          res.resume();
          return resolve(false);
        }
        const chunks: Buffer[] = [];
        const total = Number(res.headers && res.headers['content-length'] ? res.headers['content-length'] : 0);
        let downloaded = 0;
        let nextPercent = 1;
        let currentPercent = 0;
        let pctTimer: NodeJS.Timeout | null = null;
        res.on('data', (c: Buffer) => {
          chunks.push(c);
          if (total > 0) {
            downloaded += c.length;
            const percent = Math.floor((downloaded * 100) / total);
            while (nextPercent <= percent) {
              if (!opts.quiet && (nextPercent === 1 || nextPercent % 10 === 0 || nextPercent === 100)) {
                console.log(`Progress ${base}: ${nextPercent}%`);
              }
              nextPercent++;
            }
          } else {
            if (!pctTimer) {
              pctTimer = setInterval(() => {
                if (currentPercent < 99) {
                  currentPercent++;
                  if (!opts.quiet && (currentPercent === 1 || currentPercent % 10 === 0)) {
                    console.log(`Progress ${base}: ${currentPercent}%`);
                  }
                }
              }, 150);
            }
          }
        });
        res.on('end', () => {
          if (pctTimer) {
            clearInterval(pctTimer);
            pctTimer = null;
            if (!opts.quiet) console.log(`Progress ${base}: 100%`);
          } else if (total > 0 && nextPercent <= 100) {
            if (!opts.quiet) console.log(`Progress ${base}: 100%`);
          }
          try {
            fs.mkdirSync(opts.path, { recursive: true });
            fs.writeFileSync(out, Buffer.concat(chunks));
            if (!opts.quiet) console.log('Generated:', out);
          } catch (e: any) {
            console.error('ERROR:', file, e.message);
          }
          resolve(true);
        });
      });
      req.on('error', (e: any) => {
        console.error('ERROR:', file, e.message);
        resolve(false);
      });
    } catch (e: any) {
      console.error('ERROR:', file, e.message);
      resolve(false);
    }
  });
}

async function collectFilesFromDir(dir: string, acc: string[]): Promise<void> {
  const entries = await fs.promises.readdir(dir, { withFileTypes: true } as any);
  for (const entry of entries as any[]) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", ".git", "dist"].includes(entry.name)) continue;
      await collectFilesFromDir(full, acc);
    } else if (/\.(puml|uml)$/i.test(entry.name)) {
      acc.push(full);
    }
  }
}

function parseArgs(argv: string[]): Options & { makeTestsDir?: string } {
  const opts: any = { all: false, source: null, path: null, format: 'png', help: false, json: false, clean: false, cleanFirst: false };
  const a = argv.slice();
  while (a.length) {
    const x = a.shift() as string;
    if (x === '--all') opts.all = true;
    else if (x === '--source') opts.source = a.shift() || null;
    else if (x === '--path') opts.path = a.shift() || null;
    else if (x === '--format') opts.format = String(a.shift() || 'png').toLowerCase();
    else if (x === '--json') opts.json = true;
    else if (x === '--clean') opts.clean = true;
    else if (x === '--clean-first') opts.cleanFirst = true;
    else if (x === '--make-tests') opts.makeTestsDir = a.shift() || null;
    else if (x === '--help' || x === '-h') opts.help = true;
  }
  return opts as Options & { makeTestsDir?: string };
}

async function processFilesSequential(files: string[], worker: (f: string) => Promise<void>): Promise<void> {
  console.log(`Found: ${files.length}`);
  let done = 0;
  for (const f of files) {
    await worker(f);
    done++;
    console.log(`Progress: ${done}/${files.length}`);
  }
}

async function makeTestPuml(dir: string): Promise<void> {
  fs.mkdirSync(dir, { recursive: true });
  const files = [
    { name: 'sequence.puml', content: '@startuml\nAlice -> Bob : Hello\nBob --> Alice : Hi\n@enduml\n' },
    { name: 'class.puml', content: '@startuml\nclass User {\n  +id: UUID\n  +name: String\n}\nclass Account {\n  +id: UUID\n  +owner: User\n}\nUser "1" -- "*" Account\n@enduml\n' },
    { name: 'activity.puml', content: '@startuml\nstart\n:Init;\nif (ready?) then (yes)\n  :Run;\nelse (no)\n  :Wait;\nendif\nstop\n@enduml\n' },
  ];
  for (const f of files) fs.writeFileSync(path.join(dir, f.name), f.content, 'utf8');
  console.log(`Created test PUMLs in ${dir}`);
}

async function deleteOutputs(files: string[], outDir: string, format: string): Promise<number> {
  let count = 0;
  for (const file of files) {
    const base = path.basename(file).replace(/\.(puml|uml)$/i, `.${format}`);
    const out = path.join(outDir, base);
    try {
      if (fs.existsSync(out)) {
        fs.unlinkSync(out);
        console.log(`Deleted: ${out}`);
        count++;
      }
    } catch {}
  }
  return count;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const opts = parseArgs(argv);

  if (opts.makeTestsDir) {
    await makeTestPuml(opts.makeTestsDir);
    if (!opts.source && !opts.all) opts.source = opts.makeTestsDir;
  }

  if (opts.help || (!opts.all && !opts.source) || !opts.path) {
    console.log('Usage:');
    console.log('  puml-to-png --all --path <dir> [--format <png|svg>] [--json] [--clean] [--clean-first]');
    console.log('  puml-to-png --source <file-or-folder> --path <dir> [--format <png|svg>] [--json] [--clean] [--clean-first]');
    console.log('  puml-to-png --make-tests <dir> --path <outDir> [--format <png|svg>]');
    process.exit(1);
  }

  const files: string[] = [];
  if (opts.all) {
    await collectFilesFromDir(process.cwd(), files);
  } else {
    const target = opts.source as string;
    const stats = target && fs.existsSync(target) && fs.statSync(target);
    if (!stats) {
      console.error('Path does not exist:', String(target));
      process.exit(1);
    }
    if (stats.isFile() && /\.(puml|uml)$/i.test(target)) files.push(target);
    else if (stats.isDirectory()) await collectFilesFromDir(target, files);
    else {
      console.error('Not a valid .puml/.uml file or directory:', target);
      process.exit(1);
    }
  }

  if (files.length === 0) {
    console.error('\x1b[31m%s\x1b[0m', 'no .puml founded');
    process.exit(1);
  }

  if (opts.cleanFirst) {
    const deleted = await deleteOutputs(files, opts.path, opts.format);
    console.log(`Deleted ${deleted} images from ${opts.path}`);
  }
  if (opts.clean) {
    const deleted = await deleteOutputs(files, opts.path, opts.format);
    console.log(`Deleted ${deleted} images from ${opts.path}`);
    return;
  }

  let hadError = false;
  const outputs: string[] = [];
  const failures: string[] = [];
  await processFilesSequential(files, async (file) => {
    const base = path.basename(file).replace(/\.(puml|uml)$/i, `.${opts.format}`);
    const out = path.join(opts.path, base);
    const ok = await renderUsingAPI(file, opts);
    if (!ok) { hadError = true; failures.push(file); }
    else outputs.push(out);
  });

  if (hadError) process.exitCode = 1;
  if (opts.json) console.log(JSON.stringify({ count: files.length, outputs, failures }, null, 2));
}

type ConvertOptions = { all?: boolean; source?: string; path: string; format?: 'png' | 'svg' };

export async function convertUml(options: ConvertOptions): Promise<{ files: string[]; outputs: string[]; failures: string[] }> {
  const opts: Options = {
    all: Boolean(options.all),
    source: options.source ?? null,
    path: options.path,
    format: (options.format ?? 'png') as any,
    help: false,
    json: false,
    clean: false,
    cleanFirst: false,
    quiet: true,
  };
  const files: string[] = [];
  if (opts.all) await collectFilesFromDir(process.cwd(), files);
  else if (opts.source) {
    const stats = fs.existsSync(opts.source) && fs.statSync(opts.source);
    if (stats && stats.isFile() && /\.(puml|uml)$/i.test(opts.source)) files.push(opts.source);
    else if (stats && stats.isDirectory()) await collectFilesFromDir(opts.source, files);
  }
  const outputs: string[] = [];
  const failures: string[] = [];
  for (const file of files) {
    const base = path.basename(file).replace(/\.(puml|uml)$/i, `.${opts.format}`);
    const out = path.join(opts.path, base);
    const ok = await renderUsingAPI(file, opts);
    if (ok) outputs.push(out); else failures.push(file);
  }
  return { files, outputs, failures };
}

if (require.main === module) {
  // eslint-disable-next-line @typescript-eslint/no-floating-promises
  main();
}
