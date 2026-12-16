import { readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { processSchema, readProcesses } from './schema.ts'

const file = 'process.schema.json'
const schema = z.toJSONSchema(processSchema, { reused: 'ref', target: 'draft-7' })
if (process.argv.includes('--write-schema')) writeFileSync(file, `${JSON.stringify(schema, null, 2)}\n`)
if (!isDeepStrictEqual(JSON.parse(readFileSync(file, 'utf8')), schema)) {
  throw new Error('Bitte das JSON-Schema mit npm run schema aktualisieren.')
}
const ids = readProcesses().map(({ id }) => id)
console.log(`Validierte Prozesse: ${ids.join(', ')}`)
