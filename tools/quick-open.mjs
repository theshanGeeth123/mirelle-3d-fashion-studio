// This entry only uses Node built-ins. It expands the shipped runtime into
// a file URL build so that the first preview needs neither npm nor a server.
import { readFileSync, writeFileSync, readdirSync, renameSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
const root = new URL('../', import.meta.url)
const file = (path) => new URL(path, root)
const marker = '/*ASSETS_EMBEDDED_HERE*/'
export function materialise() {
  const html = readFileSync(file('portable/MIRELLE.runtime'), 'utf8')
  const parts = html.split(marker)
  if (parts.length !== 2) throw new Error('The runtime file is incomplete. Extract the full ZIP and retry.')
  const manifest = JSON.parse(readFileSync(file('ASSETS.json'), 'utf8')).files
  const files = {}
  for (const dir of ['assets', 'previews']) {
    for (const name of readdirSync(file('public/' + dir)).sort()) {
      if (!/^[\w .()-]+\.(webp|glb)$/.test(name)) continue
      const path = dir + '/' + name
      const mime = name.endsWith('.webp') ? 'image/webp' : 'model/gltf-binary'
      const data = readFileSync(file('public/' + path))
      if (manifest[path]?.sha256 && createHash('sha256').update(data).digest('hex') !== manifest[path].sha256)
        throw new Error(
          'The file ' +
            path +
            ' differs from ASSETS.json. Extract the complete archive or regenerate your asset manifest.',
        )
      files['./' + path] = 'data:' + mime + ';base64,' + data.toString('base64')
    }
  }
  for (const path of Object.keys(manifest))
    if (/^(assets|previews)\//.test(path) && !files['./' + path])
      throw new Error('Missing ' + path + ' in public/. Extract the complete ZIP first.')
  const name = 'portable/MIRELLE-Maison.html'
  writeFileSync(file(name + '.tmp'), parts[0] + JSON.stringify(files) + parts[1])
  renameSync(file(name + '.tmp'), file(name))
  console.log('Embedded ' + Object.keys(files).length + ' assets, the runtime, fonts and notices in ' + name)
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) materialise()
