#!/usr/bin/env node
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.convertUml = convertUml;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const https = __importStar(require("https"));
function renderUsingAPI(file, opts) {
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
                const chunks = [];
                const total = Number(res.headers && res.headers['content-length'] ? res.headers['content-length'] : 0);
                let downloaded = 0;
                let nextPercent = 1;
                let currentPercent = 0;
                let pctTimer = null;
                res.on('data', (c) => {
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
                    }
                    else {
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
                        if (!opts.quiet)
                            console.log(`Progress ${base}: 100%`);
                    }
                    else if (total > 0 && nextPercent <= 100) {
                        if (!opts.quiet)
                            console.log(`Progress ${base}: 100%`);
                    }
                    try {
                        fs.mkdirSync(opts.path, { recursive: true });
                        fs.writeFileSync(out, Buffer.concat(chunks));
                        if (!opts.quiet)
                            console.log('Generated:', out);
                    }
                    catch (e) {
                        console.error('ERROR:', file, e.message);
                    }
                    resolve(true);
                });
            });
            req.on('error', (e) => {
                console.error('ERROR:', file, e.message);
                resolve(false);
            });
        }
        catch (e) {
            console.error('ERROR:', file, e.message);
            resolve(false);
        }
    });
}
async function collectFilesFromDir(dir, acc) {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (["node_modules", ".git", "dist"].includes(entry.name))
                continue;
            await collectFilesFromDir(full, acc);
        }
        else if (/\.(puml|uml)$/i.test(entry.name)) {
            acc.push(full);
        }
    }
}
function parseArgs(argv) {
    const opts = { all: false, source: null, path: null, format: 'png', help: false, json: false, clean: false, cleanFirst: false };
    const a = argv.slice();
    while (a.length) {
        const x = a.shift();
        if (x === '--all')
            opts.all = true;
        else if (x === '--source')
            opts.source = a.shift() || null;
        else if (x === '--path')
            opts.path = a.shift() || null;
        else if (x === '--format')
            opts.format = String(a.shift() || 'png').toLowerCase();
        else if (x === '--json')
            opts.json = true;
        else if (x === '--clean')
            opts.clean = true;
        else if (x === '--clean-first')
            opts.cleanFirst = true;
        else if (x === '--make-tests')
            opts.makeTestsDir = a.shift() || null;
        else if (x === '--help' || x === '-h')
            opts.help = true;
    }
    return opts;
}
async function processFilesSequential(files, worker) {
    console.log(`Found: ${files.length}`);
    let done = 0;
    for (const f of files) {
        await worker(f);
        done++;
        console.log(`Progress: ${done}/${files.length}`);
    }
}
async function makeTestPuml(dir) {
    fs.mkdirSync(dir, { recursive: true });
    const files = [
        { name: 'sequence.puml', content: '@startuml\nAlice -> Bob : Hello\nBob --> Alice : Hi\n@enduml\n' },
        { name: 'class.puml', content: '@startuml\nclass User {\n  +id: UUID\n  +name: String\n}\nclass Account {\n  +id: UUID\n  +owner: User\n}\nUser "1" -- "*" Account\n@enduml\n' },
        { name: 'activity.puml', content: '@startuml\nstart\n:Init;\nif (ready?) then (yes)\n  :Run;\nelse (no)\n  :Wait;\nendif\nstop\n@enduml\n' },
    ];
    for (const f of files)
        fs.writeFileSync(path.join(dir, f.name), f.content, 'utf8');
    console.log(`Created test PUMLs in ${dir}`);
}
async function deleteOutputs(files, outDir, format) {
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
        }
        catch { }
    }
    return count;
}
async function main() {
    const argv = process.argv.slice(2);
    const opts = parseArgs(argv);
    if (opts.makeTestsDir) {
        await makeTestPuml(opts.makeTestsDir);
        if (!opts.source && !opts.all)
            opts.source = opts.makeTestsDir;
    }
    if (opts.help || (!opts.all && !opts.source) || !opts.path) {
        console.log('Usage:');
        console.log('  puml-to-png --all --path <dir> [--format <png|svg>] [--json] [--clean] [--clean-first]');
        console.log('  puml-to-png --source <file-or-folder> --path <dir> [--format <png|svg>] [--json] [--clean] [--clean-first]');
        console.log('  puml-to-png --make-tests <dir> --path <outDir> [--format <png|svg>]');
        process.exit(1);
    }
    const files = [];
    if (opts.all) {
        await collectFilesFromDir(process.cwd(), files);
    }
    else {
        const target = opts.source;
        const stats = target && fs.existsSync(target) && fs.statSync(target);
        if (!stats) {
            console.error('Path does not exist:', String(target));
            process.exit(1);
        }
        if (stats.isFile() && /\.(puml|uml)$/i.test(target))
            files.push(target);
        else if (stats.isDirectory())
            await collectFilesFromDir(target, files);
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
    const outputs = [];
    const failures = [];
    await processFilesSequential(files, async (file) => {
        const base = path.basename(file).replace(/\.(puml|uml)$/i, `.${opts.format}`);
        const out = path.join(opts.path, base);
        const ok = await renderUsingAPI(file, opts);
        if (!ok) {
            hadError = true;
            failures.push(file);
        }
        else
            outputs.push(out);
    });
    if (hadError)
        process.exitCode = 1;
    if (opts.json)
        console.log(JSON.stringify({ count: files.length, outputs, failures }, null, 2));
}
async function convertUml(options) {
    var _a, _b;
    const opts = {
        all: Boolean(options.all),
        source: (_a = options.source) !== null && _a !== void 0 ? _a : null,
        path: options.path,
        format: ((_b = options.format) !== null && _b !== void 0 ? _b : 'png'),
        help: false,
        json: false,
        clean: false,
        cleanFirst: false,
        quiet: true,
    };
    const files = [];
    if (opts.all)
        await collectFilesFromDir(process.cwd(), files);
    else if (opts.source) {
        const stats = fs.existsSync(opts.source) && fs.statSync(opts.source);
        if (stats && stats.isFile() && /\.(puml|uml)$/i.test(opts.source))
            files.push(opts.source);
        else if (stats && stats.isDirectory())
            await collectFilesFromDir(opts.source, files);
    }
    const outputs = [];
    const failures = [];
    for (const file of files) {
        const base = path.basename(file).replace(/\.(puml|uml)$/i, `.${opts.format}`);
        const out = path.join(opts.path, base);
        const ok = await renderUsingAPI(file, opts);
        if (ok)
            outputs.push(out);
        else
            failures.push(file);
    }
    return { files, outputs, failures };
}
if (require.main === module) {
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    main();
}
