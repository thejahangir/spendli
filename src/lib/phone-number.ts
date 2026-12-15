const inIndia = (digits: string) =>
  `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;

/**
 * A typed number, ready to save. Without "+" it is an Indian mobile number.
 * Null when it is not a full number.
 */
export function readPhone(text: string): string | null {
  const other = /^\s*(\+|00)/.test(text);
  let digits = text.replace(/\D/g, "");
  if (other) {
    digits = digits.replace(/^00/, "");
    if (!digits.startsWith("91")) {
      return /^[1-9]\d{9,14}$/.test(digits) ? `+${digits}` : null;
    }
    digits = digits.slice(2);
  } else if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  }
  digits = digits.replace(/^0/, "");
  return /^[6-9]\d{9}$/.test(digits) ? inIndia(digits) : null;
}

/** For the box, where +91 already stands in front */
export function phoneForBox(saved: string | null | undefined): string {
  const number = saved ? readPhone(saved) : null;
  if (!number) return saved ?? "";
  return number.startsWith("+91 ") ? number.slice(4) : number;
}
