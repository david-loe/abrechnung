import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse, stringify } from 'yaml'
import { renderPage } from '../scripts/generate.ts'
import { processSchema, readProcesses } from '../scripts/schema.ts'

const example = {
  id: 'abrechnung',
  title: 'Abrechnung anlegen',
  order: 10,
  category: 'Auslagen',
  description: 'So geht es.',
  fixture: 'expense-report-user',
  prerequisites: ['Du bist angemeldet.'],
  startPath: '/user',
  steps: [
    { title: 'Öffnen', instruction: 'Öffne das Formular.', actions: [{ type: 'click', target: { role: 'button', name: 'Neu' } }] },
    { title: 'Name', instruction: 'Gib den Namen ein.', actions: [{ type: 'fill', target: { label: 'Name' }, value: 'Büromaterial' }] }
  ],
  result: 'Das Formular ist ausgefüllt.'
}

describe('Prozesse', () => {
  it.each([
    { title: '  ' },
    { id: '../index' },
    { startPath: '//example.org' },
    { startPath: 'https://example.org' },
    { steps: [] },
    { steps: [{ ...example.steps[0], actions: [] }] },
    { steps: [{ ...example.steps[0], actions: [{ type: 'evaluate', value: 'alert(1)' }] }] },
    { steps: [{ ...example.steps[0], actions: [{ type: 'click', target: { role: 'button' } }] }] },
    { steps: [{ ...example.steps[0], actions: [{ type: 'fill', target: { label: 'Name' } }] }] },
    { steps: [{ ...example.steps[0], actions: [{ type: 'click', target: { text: 'Neu', label: 'Neu' } }] }] }
  ])('weist eine ungültige Definition zurück (%#)', (changes) => {
    expect(processSchema.safeParse({ ...example, ...changes }).success).toBe(false)
  })

  it('sortiert nach Reihenfolge und meldet Dateinamen bei doppelter ID', () => {
    const dir = mkdtempSync(join(tmpdir(), 'docs-'))
    try {
      writeFileSync(join(dir, 'abrechnung.yaml'), stringify(example))
      writeFileSync(join(dir, 'projekt.yaml'), stringify({ ...example, id: 'projekt', order: 1 }))
      expect(readProcesses(dir).map(({ id }) => id)).toEqual(['projekt', 'abrechnung'])
      writeFileSync(join(dir, 'zweite.yaml'), stringify(example))
      expect(() => readProcesses(dir)).toThrow('zweite.yaml: Error: Doppelte Prozess-ID: abrechnung')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('rendert Metadaten, Video und Schritte in der richtigen Reihenfolge', () => {
    const page = renderPage(processSchema.parse(example))
    expect(parse(page.split('---')[1])).toEqual({ title: 'Abrechnung anlegen', description: 'So geht es.' })
    expect(page).toContain('<ProcessVideo id="abrechnung"')
    expect(page).toMatch(/Voraussetzungen.*Du bist angemeldet.*Video.*1\. .*Öffnen.*2\. .*Name.*Ergebnis.*Das Formular ist ausgefüllt/s)
    expect(page).not.toContain('expense-report-user')
  })

  it('behandelt MDX, Anführungszeichen und Zeilenumbrüche als Text', () => {
    const result = 'Text "}\nimport X from "x"\n<X /> {1+1}'
    const page = renderPage(processSchema.parse({ ...example, result }))
    expect(page).not.toContain('\nimport X')
    expect(page).toContain(`<p>{${JSON.stringify(result)}}</p>`)
  })
})
