/**
 * Amount in words for printouts, e.g. 1234.5 INR → "ONE THOUSAND TWO HUNDRED AND
 * THIRTY FOUR RUPEES AND FIFTY PAISE ONLY".
 *
 * INR uses the Indian grouping (lakh / crore); every other currency uses the
 * international grouping (thousand / million / billion).
 */

const ONES = [
  "", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN",
  "ELEVEN", "TWELVE", "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN", "EIGHTEEN", "NINETEEN",
];
const TENS = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"];

/** 0–99 */
function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  return [TENS[Math.floor(n / 10)], ONES[n % 10]].filter(Boolean).join(" ");
}

/** 0–999; `and` inserts "AND" between hundreds and the rest (British style). */
function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} HUNDRED`);
  if (rest) parts.push((h ? "AND " : "") + twoDigits(rest));
  return parts.join(" ");
}

function indianWords(n: number): string {
  if (n === 0) return "ZERO";
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  n %= 10_000_000;
  const lakh = Math.floor(n / 100_000);
  n %= 100_000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(`${indianWords(crore)} CRORE`);
  if (lakh) parts.push(`${twoDigits(lakh)} LAKH`);
  if (thousand) parts.push(`${twoDigits(thousand)} THOUSAND`);
  if (n) parts.push((parts.length && n < 100 ? "AND " : "") + threeDigits(n));
  return parts.join(" ");
}

function internationalWords(n: number): string {
  if (n === 0) return "ZERO";
  const scales = ["", "THOUSAND", "MILLION", "BILLION", "TRILLION"];
  const parts: string[] = [];
  let i = 0;
  while (n > 0 && i < scales.length) {
    const chunk = n % 1000;
    if (chunk) {
      const words = (i === 0 && chunk < 100 && n >= 1000 ? "AND " : "") + threeDigits(chunk);
      parts.unshift(scales[i] ? `${words} ${scales[i]}` : words);
    }
    n = Math.floor(n / 1000);
    i++;
  }
  return parts.join(" ");
}

const UNITS: Record<string, { main: string; sub: string }> = {
  INR: { main: "RUPEES", sub: "PAISE" },
  USD: { main: "US DOLLARS", sub: "CENTS" },
  SGD: { main: "SINGAPORE DOLLARS", sub: "CENTS" },
  EUR: { main: "EUROS", sub: "CENTS" },
  GBP: { main: "POUNDS", sub: "PENCE" },
  AED: { main: "DIRHAMS", sub: "FILS" },
  JPY: { main: "YEN", sub: "SEN" },
};

export function amountInWords(amount: number | string | { toString(): string } | null | undefined, currencyCode?: string | null): string {
  const code = (currencyCode || "INR").toUpperCase();
  const unit = UNITS[code] ?? { main: code, sub: "CENTS" };
  const num = Number(amount ?? 0) || 0;
  const value = Math.abs(num);
  // Work in whole sub-units so 0.1 + 0.2 style float noise can't produce "29 PAISE".
  const totalSub = Math.round(value * 100);
  const main = Math.floor(totalSub / 100);
  const sub = totalSub % 100;
  const toWords = code === "INR" ? indianWords : internationalWords;

  let words = `${toWords(main)} ${unit.main}`;
  if (sub) words += ` AND ${twoDigits(sub)} ${unit.sub}`;
  return `${num < 0 ? "MINUS " : ""}${words} ONLY`;
}
