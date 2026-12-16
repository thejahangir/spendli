/** How amounts look while someone types them. What is kept stays plain, like "18000". */

/** Only digits and one dot reach the field, whatever is typed or pasted. */
export const cleanAmount = (text: string) =>
  text.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");

/** "1234567.5" looks like "12,34,567.5" */
export function withCommas(amount: string): string {
  const [whole, ...rest] = amount.split(".");
  const grouped = whole.replace(/\B(?=(?:\d{2})*\d{3}$)/g, ",");
  return [grouped, ...rest].join(".");
}

const SMALL =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " "
  );
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const BIG: [number, string][] = [
  [10_000_000, "crore"],
  [100_000, "lakh"],
  [1000, "thousand"],
  [100, "hundred"],
];

function words(n: number): string {
  for (const [size, name] of BIG) {
    if (n < size) continue;
    const left = n % size;
    return `${words(Math.floor(n / size))} ${name}${left ? ` ${words(left)}` : ""}`;
  }
  if (n < 20) return SMALL[n];
  const ones = n % 10;
  return TENS[Math.floor(n / 10) - 2] + (ones ? `-${SMALL[ones]}` : "");
}

/** Only from a thousand on, where an extra zero is easy to miss */
export function amountInWords(amount: string): string | null {
  const total = Math.round(Number(amount) * 100);
  if (!(total >= 100_000) || total >= 1e13) return null;
  const paise = total % 100;
  const text =
    words(Math.floor(total / 100)) +
    (paise ? ` rupees and ${words(paise)} paise` : "");
  return text[0].toUpperCase() + text.slice(1);
}
