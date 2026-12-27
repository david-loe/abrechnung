import test from 'ava'
import Formatter from './formatter.js'

test('Formatter formats dates', (t) => {
  const f = new Formatter('en', 'givenNameFirst')
  const currentYear = new Date().getUTCFullYear()
  t.is(f.date('2023-01-02'), '1/2/2023')
  t.is(f.simpleDate('2023-01-02'), '1/2')
  t.is(f.dateWithYearIfNotCurrent(`${currentYear}-01-02`), '1/2')
  t.is(f.dateWithYearIfNotCurrent(`${currentYear - 1}-01-02`), `1/2/${currentYear - 1}`)
  t.is(f.dateWithYearIfNotCurrent(`${currentYear + 1}-01-02`), `1/2/${currentYear + 1}`)
  t.is(f.dateWithYearIfNotCurrent('invalid'), '')
  t.is(f.dateTime('2023-01-02T10:05:00Z'), '1/2/2023, 10:05 AM')
  t.is(f.simpleDateTime('2023-01-02T10:05:00Z'), '1/2, 10:05 AM')
})

test('Formatter formats money', (t) => {
  const USD = { _id: 'USD', name: { de: 'Dollar', en: '', fr: '', es: '', ru: '', kk: '' } }
  const f = new Formatter('en', 'givenNameFirst')
  t.is(f.currency(10, 'EUR'), '€10.00')
  t.is(f.currency(10, 'USD'), '$10.00')
  const m = { amount: 10, currency: USD, exchangeRate: { rate: 0.85, amount: 8.5 } }
  t.is(f.money(m, 'EUR'), '€8.50')
  t.is(f.money({ amount: 10, currency: USD }, 'EUR'), '$10.00 ⚠')
  t.deepEqual(f.moneyDisplayParts(m, 'EUR'), { primary: '€8.50', secondary: '$10.00' })
  t.deepEqual(f.moneyDisplayParts({ amount: 10, currency: USD }, 'EUR'), { primary: '$10.00 ⚠' })
  t.deepEqual(f.moneyDisplayParts({ amount: 10 }, 'EUR'), { primary: '€10.00' })
  t.is(f.detailedMoney(m, 'EUR'), '$10.00 * 0.85 = €8.50')
})

test('Formatter formats names', (t) => {
  const f = new Formatter('en', 'givenNameFirst')
  t.is(f.name({ givenName: 'Jane', familyName: 'Doe' }), 'Jane Doe')
  t.is(f.name({ givenName: 'Jane', familyName: 'Doe' }, 'short'), 'Jane D.')
  f.setNameDisplayFormat('familyNameFirst')
  t.is(f.name({ givenName: 'Jane', familyName: 'Doe' }), 'Doe, Jane')
  t.is(f.name({ givenName: 'Jane', familyName: 'Doe' }, 'short'), 'Doe, J.')
})
