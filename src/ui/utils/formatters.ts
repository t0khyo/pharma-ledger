/**
 * Format a number to Western digits (0-9) while keeping Arabic locale conventions.
 * Uses 'ar-EG-u-nu-latn' where 'u-nu-latn' forces Latin (Western) numbering.
 * @param value - The number to format
 * @returns Formatted number string (e.g., "1,234.56")
 */
export const formatNumber = (value: number): string => {
  return new Intl.NumberFormat("ar-EG-u-nu-latn", {
    maximumFractionDigits: 2,
  }).format(value);
};

/**
 * Format a money amount the same way everywhere.
 * Uses Latin digits and Arabic (Egypt) grouping with exactly two decimals and
 * the EGP currency symbol, so piasters are never hidden.
 * @param amount - The amount to format
 * @returns Formatted currency string (e.g., "1,234.50 ج.م.‏")
 */
export const formatMoney = (amount: number): string => {
  return new Intl.NumberFormat("ar-EG-u-nu-latn", {
    style: "currency",
    currency: "EGP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
};
