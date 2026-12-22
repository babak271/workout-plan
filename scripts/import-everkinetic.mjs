// Rebuilds public/library from a pinned commit of everkinetic/data (CC BY-SA 4.0).
// Usage: node scripts/import-everkinetic.mjs
import {execFileSync} from 'node:child_process'
import {createWriteStream} from 'node:fs'
import {lstat, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import {fileURLToPath} from 'node:url'

const COMMIT = '446bb9a3d0c3beb6b84f7c9d77dfc8af707a2ab6'
const TARBALL = `https://codeload.github.com/everkinetic/data/tar.gz/${COMMIT}`
const EXPECTED_EXERCISES = 269
const EXPECTED_DRAWINGS = 537
const OUT = fileURLToPath(new URL('../public/library/', import.meta.url))

function fail(message) {
    throw new Error(message)
}

/** The tarball is untrusted: a link in it could point anywhere on this machine. */
async function readRegularFile(path) {
    if (!(await lstat(path)).isFile()) fail(`not a regular file: ${path}`)
    return readFile(path)
}

/** Drawings are published on our own origin, so they must not run or load anything. */
function checkDrawing(name, svg) {
    // namespace declarations and metadata are the only places a URL may appear
    const body = svg
        .replace(/<metadata[\s>][\s\S]*?<\/metadata>/g, '')
        .replace(/\sxmlns(:[\w-]+)?\s*=\s*("[^"]*"|'[^']*')/g, '')
    if (/<([\w-]+:)?script/i.test(svg)) fail(`${name}: contains a script element`)
    if (/[\s"'/]on[a-z]+\s*=/i.test(svg)) fail(`${name}: contains an event attribute`)
    if (/https?:|["'(]\s*\/\/|@import|(href|src)\s*=\s*["'](?!#)|url\(\s*["']?(?!["'#])/i.test(body))
        fail(`${name}: contains an external reference`)
}

async function readSource(dir) {
    const archive = join(dir, 'source.tar.gz')
    const response = await fetch(TARBALL)
    if (!response.ok) fail(`download failed: ${response.status} ${TARBALL}`)
    await pipeline(Readable.fromWeb(response.body), createWriteStream(archive))

    const dist = join(dir, 'dist')
    await mkdir(dist)
    const prefix = `data-${COMMIT}/dist`
    execFileSync('tar', ['-xzf', archive, '-C', dist, '--strip-components=2',
        `${prefix}/exercises.json`, `${prefix}/svg`])
    return dist
}

async function build(source) {
    const all = JSON.parse(await readRegularFile(join(source, 'exercises.json')))
    if (!(await lstat(join(source, 'svg'))).isDirectory()) fail('svg is not a directory')

    const index = []
    const steps = {}
    const drawings = new Map()
    for (const e of all.filter(e => e.svg?.length).sort((a, b) => a.id.localeCompare(b.id))) {
        if (!/^\d{4}$/.test(e.id) || steps[e.id]) fail(`unexpected or repeated id: ${e.id}`)
        // sorting puts relaxation before tension
        const svg = [...e.svg].sort()
        for (const name of svg) {
            if (!/^svg\/\d{4}-(relaxation|tension)\.svg$/.test(name)) fail(`unexpected drawing name: ${name}`)
            const bytes = await readRegularFile(join(source, name))
            checkDrawing(name, bytes.toString('utf8'))
            drawings.set(name, bytes)
        }
        index.push({
            id: e.id,
            title: e.title.trim(),
            primary: e.primary ?? [],
            secondary: e.secondary ?? [],
            equipment: e.equipment ?? [],
            svg,
        })
        steps[e.id] = e.steps ?? []
    }

    if (index.length !== EXPECTED_EXERCISES || drawings.size !== EXPECTED_DRAWINGS)
        fail(`expected ${EXPECTED_EXERCISES} exercises and ${EXPECTED_DRAWINGS} drawings, ` +
            `got ${index.length} and ${drawings.size}`)
    return {index, steps, drawings}
}

const temp = await mkdtemp(join(tmpdir(), 'everkinetic-'))
try {
    const {index, steps, drawings} = await build(await readSource(temp))
    // everything is checked before the old output goes; LICENSE.md is kept
    await rm(join(OUT, 'svg'), {recursive: true, force: true})
    await mkdir(join(OUT, 'svg'), {recursive: true})
    for (const [name, bytes] of drawings) await writeFile(join(OUT, name), bytes)
    await writeFile(join(OUT, 'index.json'), JSON.stringify(index) + '\n')
    await writeFile(join(OUT, 'steps.json'), JSON.stringify(steps) + '\n')
    console.log(`${index.length} exercises, ${drawings.size} drawings`)
} finally {
    await rm(temp, {recursive: true, force: true})
}
