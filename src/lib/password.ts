/** Nejkratší heslo, které aplikace přijme při registraci a změně hesla. */
export const MIN_PASSWORD = 8;

export function passwordTooShort(password: string): boolean {
  return password.length < MIN_PASSWORD;
}

export const SHORT_PASSWORD_MSG = `Heslo musí mít aspoň ${MIN_PASSWORD} znaků.`;

/** Server odmítl heslo jako slabé nebo uniklé (kontrola uniklých hesel). */
export function isWeakPasswordError(err: { message: string; code?: string | undefined }): boolean {
  const m = err.message.toLowerCase();
  return err.code === "weak_password" || m.includes("pwned") || m.includes("weak") || m.includes("compromised");
}

export const LEAKED_PASSWORD_MSG = "Tohle heslo se objevilo v úniku hesel nebo je příliš slabé. Zvol prosím jiné.";
