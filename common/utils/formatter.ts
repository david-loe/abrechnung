import { BaseCurrency, BaseCurrencyMoney, Cost, idDocumentToId, Locale, Money, Name, NameDisplayFormat } from '../types.js'
import { getCostBaseCurrencyAmount, getCostGrossAmount, isValidDate } from './scripts.js'

type MoneyStringOptions = { locale?: Locale; useExchangeRate?: boolean; func?: (x: number) => number; warning?: boolean }

class Formatter {
  private _dateFormat!: Intl.DateTimeFormat
  private _simpleDateFormat!: Intl.DateTimeFormat
  private _dateTimeFormat!: Intl.DateTimeFormat
  private _simpleDateTimeFormat!: Intl.DateTimeFormat
  private currencyFormats = new Map<string, Intl.NumberFormat>()
  private _floatFormat!: Intl.NumberFormat
  private _dateFormatOptions: Intl.DateTimeFormatOptions = { timeZone: 'UTC', month: 'numeric', day: 'numeric', year: 'numeric' }
  private _simpleDateFormatOptions: Intl.DateTimeFormatOptions = { timeZone: 'UTC', month: 'numeric', day: 'numeric' }
  private _dateTimeFormatOptions: Intl.DateTimeFormatOptions = {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric'
  }
  private _simpleDateTimeFormatOptions: Intl.DateTimeFormatOptions = {
    timeZone: 'UTC',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric'
  }
  private _floatFormatOptions: Intl.NumberFormatOptions = { maximumFractionDigits: 4 }
  locale!: Locale
  nameDisplayFormat!: NameDisplayFormat

  constructor(locale: Locale, nameDisplayFormat: NameDisplayFormat) {
    this.setLocale(locale)
    this.setNameDisplayFormat(nameDisplayFormat)
  }
  setLocale(locale?: Locale) {
    if (locale && locale !== this.locale) {
      this.locale = locale
      this._dateFormat = new Intl.DateTimeFormat(locale, this._dateFormatOptions)
      this._simpleDateFormat = new Intl.DateTimeFormat(locale, this._simpleDateFormatOptions)
      this._dateTimeFormat = new Intl.DateTimeFormat(locale, this._dateTimeFormatOptions)
      this._simpleDateTimeFormat = new Intl.DateTimeFormat(locale, this._simpleDateTimeFormatOptions)
      this.currencyFormats.clear()
      this._floatFormat = new Intl.NumberFormat(locale, this._floatFormatOptions)
    }
  }
  setNameDisplayFormat(nameDisplayFormat: NameDisplayFormat) {
    this.nameDisplayFormat = nameDisplayFormat
  }
  /**
   * Day + Month + Year
   */
  date(date: string | number | Date, locale?: Locale) {
    this.setLocale(locale)
    const validDate = isValidDate(date)
    if (validDate) {
      return this._dateFormat.format(validDate)
    }
    return ''
  }
  /**
   * Day + Month
   */
  simpleDate(date: string | number | Date, locale?: Locale) {
    this.setLocale(locale)
    const validDate = isValidDate(date)
    if (validDate) {
      return this._simpleDateFormat.format(validDate)
    }
    return ''
  }
  /**
   * Day + Month in the current year, Day + Month + Year otherwise
   */
  dateWithYearIfNotCurrent(date: string | number | Date, locale?: Locale) {
    const validDate = isValidDate(date)
    if (!validDate) {
      return ''
    }
    return validDate.getUTCFullYear() === new Date().getUTCFullYear() ? this.simpleDate(validDate, locale) : this.date(validDate, locale)
  }
  /**
   * Day + Month + Year + Hour + Minute
   */
  dateTime(date: string | number | Date, locale?: Locale) {
    this.setLocale(locale)
    const validDate = isValidDate(date)
    if (validDate) {
      return this._dateTimeFormat.format(validDate)
    }
    return ''
  }
  /**
   * Day + Month + Hour + Minute
   */
  simpleDateTime(date: string | number | Date, locale?: Locale) {
    this.setLocale(locale)
    const validDate = isValidDate(date)
    if (validDate) {
      return this._simpleDateTimeFormat.format(validDate)
    }
    return ''
  }
  currency(number: number, currency: string) {
    let format = this.currencyFormats.get(currency)
    if (!format) {
      format = new Intl.NumberFormat(this.locale, { style: 'currency', currency })
      this.currencyFormats.set(currency, format)
    }
    return format.format(number)
  }
  float(number: number) {
    return this._floatFormat.format(number)
  }

  money(money: BaseCurrencyMoney | Money | Cost, baseCurrency: BaseCurrency, options?: MoneyStringOptions) {
    const { useExchangeRate = true, func = (x: number) => x, locale, warning = false } = options ?? {}
    this.setLocale(locale)
    const currency = 'currency' in money ? idDocumentToId(money.currency) : baseCurrency
    const convert = useExchangeRate && currency !== baseCurrency
    let amount: number
    let displayCurrency = currency
    const exchangeRate = 'exchangeRate' in money && money.exchangeRate
    if (convert && 'positions' in money) {
      amount = getCostBaseCurrencyAmount(money, baseCurrency)
      displayCurrency = baseCurrency
    } else if (convert && exchangeRate && 'amount' in exchangeRate) {
      amount = exchangeRate.amount
      displayCurrency = baseCurrency
    } else {
      amount = 'positions' in money ? getCostGrossAmount(money) : (money.amount ?? 0)
    }
    return this.currency(func(amount), displayCurrency) + (warning || (convert && !exchangeRate) ? ' ⚠' : '')
  }
  moneyDisplayParts(money: BaseCurrencyMoney | Money | Cost, baseCurrency: BaseCurrency, locale?: Locale) {
    const primary = this.money(money, baseCurrency, { locale })
    if ('currency' in money && idDocumentToId(money.currency) !== baseCurrency && money.exchangeRate) {
      return { primary, secondary: this.money(money, baseCurrency, { locale, useExchangeRate: false }) }
    }
    return { primary }
  }
  detailedMoney(money: Money | BaseCurrencyMoney | Cost, baseCurrency: BaseCurrency, printZero = false, locale?: Locale) {
    this.setLocale(locale)
    const amount = 'positions' in money ? getCostGrossAmount(money) : money.amount
    if (amount === null || (!amount && !printZero)) return ''
    const currency = 'currency' in money ? idDocumentToId(money.currency) : baseCurrency
    const original = this.currency(amount, currency)
    if (currency === baseCurrency || !('exchangeRate' in money) || !money.exchangeRate?.rate) return original
    return `${original} * ${this.float(money.exchangeRate.rate)} = ${this.money(money, baseCurrency)}`
  }
  name(name?: Name, length: 'long' | 'short' | 'shortWithoutPoint' = 'long') {
    if (!name) {
      return ''
    }
    if (this.nameDisplayFormat === 'givenNameFirst') {
      return `${name.givenName} ${length === 'long' ? name.familyName : `${name.familyName.substring(0, 1)}${length === 'short' ? '.' : ''}`}`
    }
    return `${name.familyName}, ${length === 'long' ? name.givenName : `${name.givenName.substring(0, 1)}${length === 'short' ? '.' : ''}`}`
  }
}

export default Formatter
