const KEY = "spendli_last_login";

/** Who used this phone last. The password is never kept. */
export interface LastLogin {
  email: string;
  name: string;
}

export function rememberLogin(login: LastLogin): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(login));
  } catch {
    // Storage is blocked: the email is typed next time
  }
}

export function readLastLogin(): LastLogin | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    return typeof saved?.email === "string" && typeof saved.name === "string"
      ? { email: saved.email, name: saved.name }
      : null;
  } catch {
    return null;
  }
}

export function forgetLastLogin(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept
  }
}
