(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OtUAImportSchema = api;
})(globalThis, function () {
  'use strict';

  // Describe canonical JSON for generation. The existing exchange and planning
  // validators remain authoritative, including for legacy numeric strings.
  function describe(exchange) {
    const ref = name => ({ $ref: '#/$defs/' + name });
    const object = (properties, required = Object.keys(properties)) => ({
      type: 'object', additionalProperties: false, properties, required
    });
    const list = (items, maxItems, minItems = 0) => ({ type: 'array', items, minItems, maxItems });
    const tuple = (description, prefixItems) => ({
      type: 'array', description, prefixItems, minItems: prefixItems.length, items: false
    });
    const nullable = schema => ({ anyOf: [{ type: 'null' }, schema] });
    const text = { type: 'string', pattern: '\\S' };
    const shortText = { ...text, maxLength: 200 };
    const number = { type: 'number', minimum: 0, maximum: 1e9 };
    const positive = { type: 'number', exclusiveMinimum: 0, maximum: 1e9 };
    const count = { type: 'integer', minimum: 1, maximum: 1000 };
    const rate = { ...number, maximum: 100 };
    const allowance = { ...number, maximum: 3000 };
    const dimension = { ...positive, maximum: 3000 };
    const priceFields = [text, text, positive];
    const rowMeaning = 'Название, единица, количество, цена за единицу в рублях';
    const side = nullable(list(ref('piece'), 100, 1));
    const windowFields = [positive, positive, positive, count];
    const orderFields = {
      name: { ...text, description: 'Обезличенное имя, уникальное в пакете после удаления крайних пробелов.' },
      w: list(ref('window'), 300, 1),
      windowLabels: { ...list(shortText, 300), description: 'По одному обезличенному обозначению для каждой строки w.' },
      windowSegments: { ...list(nullable(ref('sides')), 300), description: 'По одному элементу на строку w. Для стороны длиннее 3000 мм нужны составляющие. Сумма длин составляющих должна совпасть с длиной стороны с точностью 0.000001 мм.' },
      windowPlanning: { ...list(nullable(ref('planning')), 300), description: 'По одной настройке на строку w. null сохраняет наследование.' },
      sills: list(ref('sill'), 300),
      paidWorks: { ...list(ref('paidWork'), 300), description: 'Только известные исторические работы. id уникален внутри заказа после удаления крайних пробелов.' },
      cost: list(ref('pricedRow'), 300),
      simple: list(ref('quoteRow'), 300),
      extended: list(ref('quoteRow'), 300),
      mode: { enum: ['Простое', 'Расширенное'] },
      fee: rate, vat: rate,
      paid: { const: 0 },
      format: { ...positive, description: 'Ширина формата листа, мм.' }
    };
    const requiredOrderFields = ['name', 'w', 'cost', 'simple', 'extended', 'mode', 'fee', 'vat', 'paid', 'format'];
    const defs = {
      window: { oneOf: [
        tuple('Высота, ширина, общая глубина (мм), количество', windowFields),
        tuple('Высота, ширина, левая глубина, количество, правая глубина, верхняя глубина (мм)', [...windowFields, positive, positive])
      ] },
      piece: tuple('Длина и глубина детали, мм', [dimension, dimension]),
      sides: tuple('Левая, правая, верхняя стороны. null обозначает цельную сторону.', [side, side, side]),
      planning: object({ length: allowance, depth: allowance, allowance: { ...allowance, description: 'Припуск F-профиля, мм' }, useProfile: { type: 'boolean' } }, []),
      sill: tuple('Метка, материал, длина (мм), глубина (мм), количество', [shortText, shortText, positive, positive, count]),
      paidWork: object({ id: shortText, name: shortText, quantity: positive, unit: shortText, amount: { ...positive, multipleOf: 0.01, description: 'Сумма в рублях, до копейки' } }),
      pricedRow: tuple(rowMeaning, [...priceFields, number]),
      quoteRow: tuple(rowMeaning, [...priceFields, { anyOf: [number, { const: '' }] }]),
      catalogueRow: tuple('Название, единица, закупочная цена, коммерческая цена (рубли)', [text, text, number, number]),
      order: {
        ...object(orderFields, requiredOrderFields),
        if: { properties: { mode: { const: 'Простое' } } },
        then: { properties: { simple: list(ref('pricedRow'), 300, 1) } },
        else: { properties: { extended: list(ref('pricedRow'), 300, 1) } }
      }
    };
    const example = exchange.makeImport({ version: 1, data: [{
      name: 'Пример 1', w: [[1400, 1100, 200, 1]], cost: [],
      simple: [['Работа 1', 'м', 3.9, 100]], extended: [], mode: 'Простое',
      fee: 0, vat: 0, paid: 0, format: 2000
    }], cat: [] });
    const schema = {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      description: 'Схема ответа ИИ. Используйте числа JSON. Для входного текста установлен предел 2 000 000 символов. Связи между строками и длины составных сторон проверяет программа при предпросмотре.',
      ...object({
        format: { const: exchange.FORMAT }, version: { const: exchange.VERSION },
        intent: { const: 'import-draft' },
        payload: object({ version: { const: 1 }, data: list(ref('order'), 300, 1), cat: { type: 'array', items: ref('catalogueRow') } }, ['version', 'data'])
      }),
      $defs: defs
    };
    return { format: exchange.FORMAT, version: exchange.VERSION, intent: 'import-draft', requiresValidation: true, schema, example };
  }
  return Object.freeze({ describe });
});
