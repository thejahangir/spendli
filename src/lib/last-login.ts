const KEY = "spendli_last_login";

/** Who used this phone last. The password is never kept. */
export interface LastLogin {
  /** An email or a mobile number */
  login: string;
  name: string;
  /** Logs in with Google and has no password */
  google?: boolean;
}

export function rememberLogin(login: LastLogin): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(login));
  } catch {
    // Storage is blocked: it is typed next time
  }
}

export function readLastLogin(): LastLogin | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    // Before phone numbers it was kept as "email"
    const login = saved?.login ?? saved?.email;
    return typeof login === "string" && typeof saved.name === "string"
      ? { login, name: saved.name, google: saved.google === true }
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
