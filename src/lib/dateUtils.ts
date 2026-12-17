/**
 * Returns local timezone YYYY-MM-DD string (never UTC-shifted toISOString().slice(0,10)).
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatCurrencyINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return 'Quote on request';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
}

export function calculateTwoPercentCharge(grossAmount: number) {
  const gross = Math.round(Math.max(0, grossAmount) * 100) / 100;
  const fee = Math.round(gross * 0.02 * 100) / 100;
  const net = Math.round((gross - fee) * 100) / 100;
  return { gross, fee, net };
}
