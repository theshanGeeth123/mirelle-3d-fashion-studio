import { copyFileSync, cpSync } from 'node:fs'
cpSync('licenses', 'dist/licenses', { recursive: true })
copyFileSync('CREDITS.md', 'dist/CREDITS.md')
copyFileSync('ASSETS.json', 'dist/ASSETS.json')
