export const lineCents = (quantity, price) => {
  const scaled = Number(quantity) * Number(price) * 100;
  const amount = Math.round(scaled + Math.min(1e-7, Number.EPSILON * scaled * 2));
  if (!Number.isSafeInteger(amount) || amount < 0) throw Error("Недопустимая сумма строки");
  return amount;
};

export const quoteRowAmount = row => (lineCents(row[2], row[3]) / 100).toFixed(2);
