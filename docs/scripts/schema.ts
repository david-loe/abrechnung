import { readdirSync, readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { z } from 'zod'

export const roles = {
  admin: 'admin',
  'travel-user': 'appliedFor:travel',
  'travel-approver': 'approve/travel',
  'travel-approved': 'appliedFor:travel',
  'travel-stages': 'appliedFor:travel',
  'advance-user': 'appliedFor:advance',
  'advance-approver': 'approve/advance',
  'advance-approved': 'appliedFor:advance',
  'health-user': 'inWork:healthCareCost',
  'expense-report-user': 'inWork:expenseReport',
  'expense-empty': 'inWork:expenseReport',
  'expense-ready': 'inWork:expenseReport',
  'expense-returned': 'inWork:expenseReport',
  'project-review': 'user',
  'expense-review': 'examine/expenseReport',
  'expense-booking': 'book/expenseReport'
}

const processId = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
const text = z.string().trim().min(1)
const path = z.string().regex(/^\/(?!\/)[a-zA-Z0-9/_-]*$/)
const target = z.union([
  z.strictObject({
    role: z.enum(['button', 'heading', 'link', 'option', 'checkbox', 'textbox', 'combobox', 'row', 'tab', 'menuitem', 'spinbutton']),
    name: text
  }),
  z.strictObject({ id: z.string().regex(/^[a-zA-Z][a-zA-Z0-9._:/-]*$/) }),
  z.strictObject({ checkbox: z.number().int().positive() }),
  z.strictObject({ editRow: text }),
  z.strictObject({ selectRow: text }),
  z.strictObject({ columnFilter: text }),
  z.strictObject({ role: z.literal('spinbutton') }),
  z.strictObject({ label: text }),
  z.strictObject({ placeholder: text }),
  z.strictObject({ text })
])
const element = { target, scope: z.literal('dialog').optional(), occurrence: z.number().int().positive().optional() }
const action = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('click'), ...element, closesDialog: z.literal(true).optional() }),
  z.strictObject({ type: z.enum(['check', 'expectVisible']), ...element }),
  z.strictObject({ type: z.enum(['fill', 'press', 'selectOption']), ...element, value: text }),
  z.strictObject({ type: z.literal('upload'), ...element, receipt: z.enum(['paper', 'health']) }),
  z.strictObject({ type: z.literal('fillDate'), ...element, daysAhead: z.number().int().min(0).max(365) }),
  z.strictObject({ type: z.literal('confirmClick'), ...element, message: text }),
  z.strictObject({ type: z.literal('download'), ...element }),
  z.strictObject({ type: z.literal('expectURL'), path })
])
const step = z.strictObject({
  title: text,
  instruction: text,
  durationMs: z.number().int().min(1000).max(30000).optional(),
  actions: z.array(action).min(1),
  verifyDraft: z.strictObject({ name: text, project: text }).optional()
})
export const processSchema = z.strictObject({
  id: processId,
  title: text,
  description: text,
  category: text,
  order: z.number().int().nonnegative(),
  fixture: z.enum(Object.keys(roles) as (keyof typeof roles)[]),
  startPath: path,
  prerequisites: z.array(text),
  steps: z.array(step).min(1),
  next: processId.optional(),
  result: text
})
export type Process = z.infer<typeof processSchema>
export type Action = z.infer<typeof action>
export type Target = z.infer<typeof target>

export function readProcesses(directory = 'processes') {
  const processes = []
  const ids = new Set<string>()
  for (const file of readdirSync(directory)
    .filter((file) => file.endsWith('.yaml'))
    .sort()) {
    try {
      const process = processSchema.parse(parse(readFileSync(`${directory}/${file}`, 'utf8')))
      if (ids.has(process.id)) throw new Error(`Doppelte Prozess-ID: ${process.id}`)
      if (file !== `${process.id}.yaml`) throw new Error('Dateiname und Prozess-ID müssen übereinstimmen')
      ids.add(process.id)
      processes.push(process)
    } catch (error) {
      throw new Error(`${file}: ${error}`)
    }
  }
  if (!processes.length) throw new Error('Keine YAML-Prozesse gefunden')
  for (const { id, next } of processes) {
    if (next && (!ids.has(next) || next === id)) throw new Error(`${id}: Ungültiger Folgeschritt ${next}`)
  }
  return processes.sort((a, b) => a.order - b.order)
}
