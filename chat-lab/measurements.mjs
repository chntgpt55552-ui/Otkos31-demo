export function dimensions(row) {
  const [height, width, left, count, right = left, top = left] = row.map(Number);
  return {height, width, left, right, top, count};
}

export function measuredOrder(rows) {
  const parts = [];
  let count = 0;
  let length = 0;
  let area = 0;
  for (const row of rows) {
    const {height, width, left, right, top, count: quantity} = dimensions(row);
    if (![height, width, left, right, top].every(n => Number.isFinite(n) && n > 0) ||
        !Number.isSafeInteger(quantity) || quantity <= 0 || count + quantity > 3333) {
      throw Error("Проверьте размеры и количество окон, максимум 3333 окна");
    }
    length += (2 * height + width) * quantity;
    area += (height * (left + right) + width * top) * quantity;
    for (let i = 0; i < quantity; i++) {
      count++;
      parts.push({id: count + "-Л", w: height, h: left},
        {id: count + "-П", w: height, h: right},
        {id: count + "-В", w: width, h: top});
    }
  }
  if (!count) throw Error("Добавьте замеры");
  return {parts, count, meters: length / 1000, area: area / 1e6};
}
