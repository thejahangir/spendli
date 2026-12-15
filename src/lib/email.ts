const COMMON = [
  "gmail.com",
  "yahoo.com",
  "yahoo.in",
  "yahoo.co.in",
  "hotmail.com",
  "outlook.com",
  "outlook.in",
  "rediffmail.com",
  "icloud.com",
  "live.com",
];
/** Real ones that look like a typing mistake in one of the above */
const ALSO_REAL = ["ymail.com", "mail.com", "email.com", "live.in"];

/** What is wrong with a typed email, or null when it is fine */
export function emailProblem(email: string): string | null {
  if (!email.trim()) return "Please enter your email.";
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())
    ? null
    : "Please check this. An email looks like anita@gmail.com.";
}

/** True when one letter is wrong, missing, extra, or two are swapped */
function oneSlip(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const restA = a.slice(i);
  const restB = b.slice(i);
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA[0] === restB[1] &&
      restA[1] === restB[0] &&
      restA.slice(2) === restB.slice(2))
  );
}

/** "anita@gmial.com" gives "anita@gmail.com". Null when nothing looks wrong. */
export function betterEmail(email: string): string | null {
  const [name, typed, ...more] = email.trim().split("@");
  if (!name || !typed || more.length) return null;
  const domain = typed.toLowerCase();
  if (COMMON.includes(domain) || ALSO_REAL.includes(domain)) return null;

  const fixed = domain.replace(
    /[.,](con|cmo|ocm|comm|cim|vom|xom|cm|co|om)$|,com$/,
    ".com"
  );
  const [site, ...ending] = fixed.split(".");
  let match: string | undefined;
  if (site === "gmail") match = "gmail.com";
  else if (COMMON.includes(fixed)) match = fixed;
  else if (!ending.length) match = COMMON.find((c) => c === `${site}.com`);
  // "yahoo.it" is real, only the part before the dot may have a slip
  else if (!COMMON.some((c) => c.split(".")[0] === site)) {
    match = COMMON.find((c) => oneSlip(fixed, c));
  }
  return match ? `${name}@${match}` : null;
}
