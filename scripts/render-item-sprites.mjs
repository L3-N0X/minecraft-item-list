#!/usr/bin/env node
// Renders item sprites for public/items (shaded) and public/items_no_shadow (flat)
// with https://github.com/ewanhowell5195/block-model-renderer.
//
// The renderer is not a project dependency (it needs native gl/skia packages).
// Clone it once and run `npm install` inside it:
//   git clone https://github.com/ewanhowell5195/block-model-renderer ~/coding/typescript/block-model-renderer
//   cd ~/coding/typescript/block-model-renderer && npm install
//
// Usage (run with node, not bun, because of the native gl bindings):
//   node scripts/render-item-sprites.mjs --version=26.4 brittle_ice icicle ...
//   BMR_PATH=/other/path node scripts/render-item-sprites.mjs --version=26.4 --all
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const BMR_PATH =
    process.env.BMR_PATH ??
    path.join(os.homedir(), 'coding', 'typescript', 'block-model-renderer')
const { renderItem, prepareAssets } = await import(
    pathToFileURL(path.join(BMR_PATH, 'src', 'node.js')).href
)

const args = process.argv.slice(2)
const version = args.find((a) => a.startsWith('--version='))?.split('=')[1]
if (!version) throw new Error('Pass --version=<minecraft version>')
let ids = args.filter((a) => !a.startsWith('--'))

const SIZE = 128
const ROOT = process.cwd()
const OUT_SHADOW = path.join(ROOT, 'public', 'items')
const OUT_FLAT = path.join(ROOT, 'public', 'items_no_shadow')
const CACHE_DIR = path.join(os.tmpdir(), 'minecraft-item-list-jars')

async function clientJar(id) {
    const jarPath = path.join(CACHE_DIR, `${id}.jar`)
    if (fs.existsSync(jarPath)) return jarPath
    fs.mkdirSync(CACHE_DIR, { recursive: true })
    const manifest = await fetch(
        'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
    ).then((r) => r.json())
    const entry = manifest.versions.find((v) => v.id === id)
    if (!entry) throw new Error(`Unknown Minecraft version ${id}`)
    const meta = await fetch(entry.url).then((r) => r.json())
    console.log(`Downloading ${id} client.jar...`)
    const res = await fetch(meta.downloads.client.url)
    if (!res.ok) throw new Error(`client.jar fetch failed (${res.status})`)
    fs.writeFileSync(jarPath, Buffer.from(await res.arrayBuffer()))
    return jarPath
}

if (args.includes('--all')) {
    const items = JSON.parse(
        fs.readFileSync(
            path.join(
                ROOT,
                'public',
                'data',
                'versions',
                version,
                'items.json'
            ),
            'utf-8'
        )
    ).items
    ids = Object.keys(items)
}
if (ids.length === 0) throw new Error('Pass item ids or --all')

const assets = await prepareAssets([await clientJar(version)])

for (const id of ids) {
    for (const [lighting, dir] of [
        ['item', OUT_SHADOW],
        ['off', OUT_FLAT],
    ]) {
        await renderItem({
            id,
            assets,
            lighting,
            width: SIZE,
            height: SIZE,
            path: path.join(dir, `${id}.png`),
        })
    }
    console.log('rendered', id)
}
