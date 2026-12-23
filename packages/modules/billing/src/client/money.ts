// Stripe counts an amount in the currency's smallest unit, and its list of
// units differs from the one browsers know. It counts UGX and ISK in
// hundredths, though neither has them.
const whole = new Set(
  "BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF".split(" ")
)
const thousandths = new Set("BHD JOD KWD OMR TND".split(" "))

function unitsPer(currency: string) {
  if (whole.has(currency)) return 1
  return thousandths.has(currency) ? 1000 : 100
}

/**
 * Shows an amount from the billing API, such as $19 or €4.50. Leaves out the
 * decimals of a whole amount, unless `decimals` asks for them, as a column of
 * figures does.
 * @param locale The reader's language, such as "en-US". Defaults to the browser's.
 */
export function formatMoney(
  { amount, currency }: { amount: number; currency: string },
  { locale, decimals = false }: { locale?: string; decimals?: boolean } = {}
) {
  const code = currency.toUpperCase()
  const value = amount / unitsPer(code)
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: code,
    ...(!decimals && Number.isInteger(value) && { minimumFractionDigits: 0 }),
  }).format(value)
}
