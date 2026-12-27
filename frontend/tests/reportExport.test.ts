import type { ExpenseReport, Travel } from 'abrechnung-common/types.js'
import { describe, expect, it } from 'vitest'
import { reportToCSV } from '../src/reportExport.js'

describe('reportToCSV', () => {
  it('exports country fractions on their own rows and assigns the overnight allowance once', () => {
    const date = '2026-03-05'
    const austria = { _id: 'AT', name: { en: 'Austria' } }
    const germany = { _id: 'DE', name: { en: 'Germany' } }
    const report = {
      reference: 1,
      name: 'Conference',
      project: { identifier: 'P-1', baseCurrency: 'EUR' },
      owner: { name: { givenName: 'Test', familyName: 'User' } },
      startDate: date,
      endDate: date,
      destinationPlace: { place: 'Berlin', country: germany },
      stages: [],
      expenses: [],
      advances: [],
      addUp: [],
      days: [
        {
          date,
          purpose: 'professional',
          cateringRefund: { breakfast: true, lunch: true, dinner: true },
          overnightRefund: true,
          lumpSums: {
            catering: [
              { country: austria, rate: 'daily', fraction: { numerator: 4, denominator: 12 }, refund: { amount: 10 } },
              { country: germany, rate: 'daily', fraction: { numerator: 3, denominator: 12 }, refund: { amount: 8.25 } }
            ],
            overnight: { country: germany, refund: { amount: 47 } }
          }
        }
      ]
    } as unknown as Travel<string>
    const csv = reportToCSV(report, [], 'en', (key) => key)
    expect(csv).toMatch(/2026-03-05;Austria;.*;10;0;4\/12/)
    expect(csv).toMatch(/2026-03-05;Germany;.*;8.25;47;3\/12/)
  })

  it('keeps foreign expense rows unconverted and adds an EUR summary', () => {
    const currency = { _id: 'USD' }
    const project = { _id: 'project', identifier: 'P-1', baseCurrency: 'EUR', name: 'Project', organisation: 'organisation' }
    const report = {
      _id: 'report',
      name: 'Foreign expenses',
      reference: 1,
      owner: { name: { givenName: 'Test', familyName: 'User' } },
      project,
      organisation: project.organisation,
      currency,
      exchangeRateDate: '2026-08-16T00:00:00.000Z',
      exchangeRate: 0.9,
      expenses: [
        {
          _id: 'expense',
          description: 'Taxi',
          cost: {
            currency,
            date: '2026-08-16T00:00:00.000Z',
            receipts: [],
            positions: [
              {
                _id: 'position',
                kind: 'manual',
                description: 'Ride',
                grossAmount: 100.02,
                vatRate: 0,
                project,
                category: { _id: 'category', name: 'Travel' }
              }
            ]
          }
        }
      ],
      advances: [],
      addUp: [
        {
          project,
          currency,
          expenses: { amount: 100.02 },
          advance: { amount: 40 },
          total: { amount: 100.02 },
          balance: { amount: 60.02 },
          advanceOverflow: false,
          negativeTotal: false
        }
      ]
    } as unknown as ExpenseReport<string>

    const csv = reportToCSV(report, [], 'en', (key, values) => (values ? `${key} ${values.currency}` : key))

    expect(csv).toContain('Taxi;Ride;2026-08-16;100.02;100.02;0;0;USD;;;;P-1;Travel;')
    expect(csv).toContain('csv.baseCurrencyAmount EUR')
    expect(csv).toContain('csv.sections.summary')
    expect(csv).toContain('labels.balanceInBaseCurrency EUR')
    expect(csv).toContain('P-1;100.02;40;60.02;USD;54.02')
  })
})
