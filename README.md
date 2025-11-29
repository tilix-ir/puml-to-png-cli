# puml-to-png

Convert PlantUML (`.puml`/`.uml`) diagrams to images with a single command. Designed for keeping GitHub docs up to date: point `--source` at your diagrams and `--path` at your docs folder, then rerun the same command to refresh images anytime.

## Install

- Local development (no publish required):

```
npm link
```

- Global install from npm (after you publish):

```
npm i -g puml-to-png
```

## Quick Start

1) Create a file `sample.puml`:

```
@startuml
Alice -> Bob : Hello
Bob --> Alice : Hi
@enduml
```

2) Generate an image:

```
puml-to-png --source sample.puml --path out --format png
```

- Output: `out/sample.png`

## CLI Usage

```
puml-to-png --all --path <dir> [--format <png|svg>] [--json] [--clean] [--clean-first]
puml-to-png --source <file-or-folder> --path <dir> [--format <png|svg>] [--json] [--clean] [--clean-first]
puml-to-png --make-tests <dir> --path <outDir> [--format <png|svg>]
```

Options:
- `--source <file-or-folder>`: Source `.puml`/`.uml` file or directory
- `--all`: Scan from current directory recursively for `.puml`/`.uml`
- `--path <dir>`: Output directory (required)
- `--format <png|svg>`: Output format, default `png`
- `--json`: Print a JSON summary `{ count, outputs, failures }`
- `--clean`: Delete output images for discovered files and exit
- `--clean-first`: Delete then render fresh outputs in one run
- `--make-tests <dir>`: Generate example `.puml` files into `<dir>`

## Examples

- Convert all diagrams under current folder:

```
puml-to-png --all --path images --format png
```

- Convert a folder:

```
puml-to-png --source diagrams --path images
```

- Live progress for each file (1%, 10%, 20%, … 100%) is shown during download. Overall progress prints `Progress: i/N` after each image.

## GitHub Docs Workflow

- Keep repo documentation up to date with one command:

```
# regenerate images from diagrams/ into docs/uml
puml-to-png --source diagrams --path docs/uml --format png

# commit and push
git add docs/uml
git commit -m "docs: refresh UML images"
git push
```

- CI suggestion (GitHub Actions): run on push to regenerate images and publish docs.
You can trigger this CLI and commit artifacts or publish to Pages depending on your flow.

```
puml-to-png --source sample.puml --path out --format svg --local --plantuml-jar C:\\tools\\plantuml.jar
```

- Offline rendering using `plantuml` in PATH:

```
puml-to-png --source sample.puml --path out --local
```

## Output

- Images are saved under `--path` with the input file’s basename and requested `--format`.
- Example: `diagrams/arch.puml` → `out/arch.png`.

## Errors & Exit Codes

- If no `.puml`/`.uml` files are found, prints a red message: `no .puml founded` and exits with code `1`.
- Any failed render produces a non-zero exit code.

## Programmatic API

- Import and use from Node:

```
const { convertUml } = require('puml-to-png/puml-to-js.js');

const result = await convertUml({ source: 'diagrams', path: 'docs/uml', format: 'png' });
console.log(result);
```

## Environment Variables

- None needed for remote mode.

## License

MIT
