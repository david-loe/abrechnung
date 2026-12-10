import type { Category, Project } from 'abrechnung-common/types.js'
import { describe, expect, it } from 'vitest'
import {
  advanceImportTemplateFields,
  expenseReportImportTemplateFields,
  parseCsvBoolean,
  parseCsvNumber,
  parseCsvRows,
  prepareExpenseRows,
  travelImportTemplateFields
} from '@/csvImport.js'

describe('CSV import value parsing', () => {
  it('exposes templates for all report creation fields', () => {
    expect(advanceImportTemplateFields).toEqual([
      'owner',
      'name',
      'reason',
      'budget.amount',
      'budget.currency',
      'exchangeRateDate',
      'project',
      'comment',
      'bookingRemark'
    ])
    expect(travelImportTemplateFields).toContain('destinationPlace.country')
    expect(travelImportTemplateFields).toContain('a1Certificate.exactAddress')
    expect(travelImportTemplateFields).toContain('advances')
    expect(expenseReportImportTemplateFields).toEqual(['owner', 'name', 'project', 'currency', 'advances'])
  })

  it('parses decimal point and decimal comma numbers', () => {
    expect(parseCsvNumber('12.50')).toBe(12.5)
    expect(parseCsvNumber('12,50')).toBe(12.5)
    expect(parseCsvNumber('')).toBeUndefined()
    expect(() => parseCsvNumber('twelve')).toThrow("Invalid number: 'twelve'")
  })

  it('parses explicit boolean values', () => {
    expect(parseCsvBoolean('true')).toBe(true)
    expect(parseCsvBoolean('1')).toBe(true)
    expect(parseCsvBoolean('FALSE')).toBe(false)
    expect(parseCsvBoolean('0')).toBe(false)
    expect(parseCsvBoolean('')).toBeUndefined()
    expect(() => parseCsvBoolean('yes')).toThrow('Use true/false or 1/0')
  })
})

describe('expense CSV import', () => {
  const fullHeader =
    'cost.date;description;cost.positions.0.description;cost.positions.0.grossAmount;cost.currency;cost.positions.0.project;cost.positions.0.category;cost.positions.0.vatRate;note'
  const shortHeader = 'cost.date;description;cost.positions.0.grossAmount;cost.currency'
  const report = { project: { _id: 'report-project' } as Project<string> }
  const meals = { _id: 'meals', for: 'ExpenseReport' } as Category<string>
  const supplies = { _id: 'supplies', for: 'both' } as Category<string>
  const projects = [{ _id: 'other-project' }]

  it.each([
    [
      'template',
      [
        '"#In Zeile 3 starten ""Datum""";Beschreibung;Beschreibung;Brutto;Währung;Projekt;Kategorie;MwSt. %;Bemerkung',
        fullHeader,
        '01.01.1900;Beschreibung1;;0;UGX;;;;'
      ].join('\r\n')
    ],
    ['four columns', `${shortHeader}\n01.01.1900;Beschreibung1;0;UGX`]
  ])('imports a zero UGX expense from the %s', (_, csv) => {
    expect(prepareExpenseRows(parseCsvRows(csv), report, projects, [meals])).toEqual([
      {
        description: 'Beschreibung1',
        cost: {
          date: '1900-01-01',
          currency: 'UGX',
          positions: [{ kind: 'manual', grossAmount: 0, project: 'report-project', category: 'meals', vatRate: 0 }]
        }
      }
    ])
  })

  it('keeps explicit position fields and applies the report category to empty cells', () => {
    const rows = parseCsvRows(
      [fullHeader, '02.01.2026;Lunch;Coffee;12,50;EUR;other-project;meals;7;Receipt', '03.01.2026;Pens;;5;EUR;;;;'].join('\n')
    )
    const expenses = prepareExpenseRows(rows, { ...report, category: supplies }, projects, [meals, supplies])
    expect(expenses[0]).toEqual({
      description: 'Lunch',
      note: 'Receipt',
      cost: {
        date: '2026-01-02',
        currency: 'EUR',
        positions: [{ kind: 'manual', description: 'Coffee', grossAmount: 12.5, project: 'other-project', category: 'meals', vatRate: 7 }]
      }
    })
    expect(expenses[1].cost.positions[0].category).toBe('supplies')
  })

  it.each([
    ['missing amount', '03.01.2026;Pens;;;EUR;;meals;;', /data row 2.*grossAmount/],
    ['unknown project', '03.01.2026;Pens;;0;EUR;unknown;meals;;', /data row 2.*project.*unknown/],
    ['ambiguous category', '03.01.2026;Pens;;0;EUR;;;;', /data row 2.*category/]
  ])('rejects the batch and identifies the field for %s', (_, invalid, message) => {
    const rows = parseCsvRows([fullHeader, '02.01.2026;Lunch;;12;EUR;;meals;;', invalid].join('\n'))
    expect(() => prepareExpenseRows(rows, report, projects, [meals, supplies])).toThrow(message)
  })
})
