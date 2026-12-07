// Local calendar date as YYYY-MM-DD (toISOString would give the UTC date, a day early in IST mornings).
export const localISO = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
