import type { Payment } from '../types/studio'

// These are the CRM's configured estimates, not statutory tax rates.
const RATE_CHANGE = '2027-01-01'
const studioDateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
})

export function studioDay(value?: string | Date | null): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = value ? new Date(value) : new Date()
  return studioDateFormat.format(Number.isNaN(date.getTime()) ? new Date() : date)
}

export function expectedReceiptDay(dueDate?: string | null, today = studioDay()): string {
  return dueDate && dueDate > today ? dueDate : today
}

export function paymentTaxDate(payment: Pick<Payment, 'status' | 'paidAt' | 'dueDate'>, today = studioDay()): string {
  return payment.status === 'paid'
    ? studioDay(payment.paidAt || payment.dueDate || today)
    : expectedReceiptDay(payment.dueDate, today)
}

export function taxRate(date?: string | null): number {
  return studioDay(date) >= RATE_CHANGE ? .40 : .60
}

const roundMoney = (value: number) => Math.round(value * 100) / 100
export const invoiceContribution = (amount: number) => roundMoney(amount * .04)
export const invoiceGross = (amount: number, invoiced?: boolean) => invoiced ? roundMoney(amount + invoiceContribution(amount) + 2) : amount
export const invoiceTax = (amount: number, invoiced?: boolean, date?: string | null) => invoiced ? roundMoney(invoiceGross(amount, true) * taxRate(date)) : 0
export const invoiceNet = (amount: number, invoiced?: boolean, date?: string | null) => invoiced ? roundMoney(invoiceGross(amount, true) - invoiceTax(amount, true, date)) : amount

export function rollingSalaryMonths(endMonth: string): string[] {
  const [year, month] = endMonth.split('-').map(Number)
  return Array.from({ length: 12 }, (_, i) => {
    const date = new Date(Date.UTC(year, month - 12 + i, 1))
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
  })
}
