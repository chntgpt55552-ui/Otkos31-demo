'use strict';
// Integer arithmetic on the decimal representation; round once, half away from zero.
function otScaled(scale, ...values) {
 let coefficient = 1n, exponent = scale;
 for (const value of values) {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) throw Error('Некорректная сумма');
  const n = Number(value);
  if (!Number.isFinite(n)) throw Error('Некорректная сумма');
  const [digits, power = '0'] = String(n).split('e');
  const fractions = (digits.split('.')[1] || '').length;
  coefficient *= BigInt(digits.replace('.', ''));
  exponent += Number(power) - fractions;
 }
 let rounded;
 if (exponent >= 0) rounded = coefficient * 10n ** BigInt(exponent);
 else {
  const divisor = 10n ** BigInt(-exponent);
  const magnitude = coefficient < 0n ? -coefficient : coefficient;
  rounded = ((magnitude + divisor / 2n) / divisor) * (coefficient < 0n ? -1n : 1n);
 }
 const result = Number(rounded);
 if (!Number.isSafeInteger(result)) throw Error('Сумма превышает точность учёта');
 return result;
}

if (typeof module !== 'undefined') module.exports = otScaled;
