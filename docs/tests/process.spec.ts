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
    { fixture: 'unknown' },
    { steps: [] },
    { steps: [{ ...example.steps[0], actions: [] }] },
    ...[
      { type: 'upload', target: { label: 'Belege' }, receipt: '../private.pdf' },
      { type: 'fillDate', target: { label: 'Von' }, daysAhead: -1 },
      { type: 'click', target: { checkbox: 0 } },
      { type: 'click', target: { id: 'a,button' } },
      { type: 'click', target: { placeholder: 'Ort' }, occurrence: 0 },
      { type: 'confirmClick', target: { text: 'Speichern' } }
    ].map((action) => ({ steps: [{ ...example.steps[0], actions: [action] }] })),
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

  it('verlinkt einen vorhandenen Folgeschritt und erkennt ungültige Verweise', () => {
    const dir = mkdtempSync(join(tmpdir(), 'docs-'))
    try {
      const file = join(dir, 'abrechnung.yaml')
      writeFileSync(file, stringify({ ...example, next: 'abrechnung' }))
      expect(() => readProcesses(dir)).toThrow('Ungültiger Folgeschritt abrechnung')
      writeFileSync(file, stringify({ ...example, next: 'einreichen' }))
      expect(() => readProcesses(dir)).toThrow('Ungültiger Folgeschritt einreichen')
      writeFileSync(join(dir, 'einreichen.yaml'), stringify({ ...example, id: 'einreichen', title: 'Jetzt einreichen', order: 20 }))
      const [first, next] = readProcesses(dir)
      expect(renderPage(first, next)).toContain('<a href="../einreichen/">{"Jetzt einreichen"}</a>')
      expect(renderPage(next)).not.toContain('## Weiter')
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

  it('rendert im Pull Request die vollständige Textanleitung ohne Videokomponente', () => {
    const process = processSchema.parse(example)
    const page = renderPage(process, undefined, false)
    expect(page).not.toContain('ProcessVideo')
    expect(page).not.toContain('## Video')
    expect(page).toMatch(/Voraussetzungen.*Du bist angemeldet.*Schritt für Schritt.*Öffne das Formular.*Gib den Namen ein.*ausgefüllt/s)
  })

  it('behandelt MDX, Anführungszeichen und Zeilenumbrüche als Text', () => {
    const result = 'Text "}\nimport X from "x"\n<X /> {1+1}'
    const page = renderPage(processSchema.parse({ ...example, result }))
    expect(page).not.toContain('\nimport X')
    expect(page).toContain(`<p>{${JSON.stringify(result)}}</p>`)
  })
})
