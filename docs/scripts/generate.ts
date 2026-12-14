import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { stringify } from 'yaml'
import type { Process } from './schema.ts'

// Encode all Markdown/MDX punctuation as text, including line breaks.
function literal(value: string) {
  return `{${JSON.stringify(value)}}`
}

export function renderPage(process: Process, next?: Process) {
  const { title, description, id, prerequisites, steps, result } = process
  const lines = [
    '---',
    stringify({ title, description }).trimEnd(),
    '---',
    '',
    "import ProcessVideo from '../../../components/ProcessVideo.astro'",
    '',
    `<p>${literal(description)}</p>`,
    ''
  ]
  if (prerequisites.length) lines.push('## Voraussetzungen', '', ...prerequisites.map((item) => `- ${literal(item)}`), '')
  lines.push('## Video', '', `<ProcessVideo id="${id}" title={frontmatter.title} />`, '', '## Schritt für Schritt', '')
  for (const [index, step] of steps.entries()) {
    // Starlight also uses the Markdown heading text for its table of contents.
    const heading = step.title.replace(/[^\p{L}\p{N} ]/gu, (char) => `&#${char.codePointAt(0)};`)
    lines.push(`### ${index + 1}. ${heading}`, '', `<p>${literal(step.instruction)}</p>`, '')
  }
  lines.push('## Ergebnis', '', `<p>${literal(result)}</p>`, '')
  if (next) lines.push('## Weiter', '', `<a href="../${next.id}/">${literal(next.title)}</a>`, '')
  return lines.join('\n')
}

export function generatePages(processes: Process[]) {
  const directory = 'src/content/docs/anleitungen'
  rmSync(directory, { recursive: true, force: true })
  mkdirSync(directory, { recursive: true })
  for (const process of processes)
    writeFileSync(
      `${directory}/${process.id}.mdx`,
      renderPage(
        process,
        processes.find(({ id }) => id === process.next)
      )
    )
}
