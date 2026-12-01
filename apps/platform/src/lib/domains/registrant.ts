// The holder of every managed domain (E51): BrotaSites itself, as a company. Its data comes only
// from the environment (DOMAIN_REGISTRANT_*), is checked when the server starts
// (instrumentation.ts) and before every registration, and never reaches the browser or the logs:
// errors name the variables, never their values.

export interface Registrant {
  /** CNPJ, digits only (14), with valid check digits. */
  cnpj: string;
  /** Razão social. */
  organization: string;
  /** The person who answers for the domains (registry contact). */
  firstName: string;
  lastName: string;
  address: string;
  city: string;
  /** UF, two letters ("SP"). */
  state: string;
  /** CEP, digits only (8). */
  postalCode: string;
  /** E.164 digits with the country code ("5511999999999"). */
  phone: string;
  email: string;
  country: "BR";
}

export const REGISTRANT_VARIABLES = {
  cnpj: "DOMAIN_REGISTRANT_CNPJ",
  organization: "DOMAIN_REGISTRANT_ORGANIZATION",
  firstName: "DOMAIN_REGISTRANT_FIRST_NAME",
  lastName: "DOMAIN_REGISTRANT_LAST_NAME",
  address: "DOMAIN_REGISTRANT_ADDRESS",
  city: "DOMAIN_REGISTRANT_CITY",
  state: "DOMAIN_REGISTRANT_STATE",
  postalCode: "DOMAIN_REGISTRANT_POSTAL_CODE",
  phone: "DOMAIN_REGISTRANT_PHONE",
  email: "DOMAIN_REGISTRANT_EMAIL",
} as const satisfies Record<Exclude<keyof Registrant, "country">, string>;

const UFS = new Set(
  "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" "),
);

/** Whether a CNPJ (any punctuation) has 14 digits and valid check digits. */
export function isValidCnpj(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) return false;
  const check = (length: number) => {
    const weights =
      length === 12
        ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
        : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((total, weight, index) => total + weight * Number(digits[index]), 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return check(12) === Number(digits[12]) && check(13) === Number(digits[13]);
}

export type RegistrantResult =
  | { ok: true; registrant: Registrant }
  | { ok: false; invalid: string[] };

/** Reads and checks the holder's data. On failure, only the variable names are returned. */
export function registrantFromEnv(
  env: Record<string, string | undefined> = process.env,
): RegistrantResult {
  const read = (key: keyof typeof REGISTRANT_VARIABLES) =>
    (env[REGISTRANT_VARIABLES[key]] ?? "").trim();
  const invalid: string[] = [];
  const need = (key: keyof typeof REGISTRANT_VARIABLES, ok: (value: string) => boolean) => {
    const value = read(key);
    if (!value || !ok(value)) invalid.push(REGISTRANT_VARIABLES[key]);
    return value;
  };
  const text = (max: number) => (value: string) => value.length <= max && !/[<>\n\r]/.test(value);
  const cnpj = need("cnpj", isValidCnpj).replace(/\D/g, "");
  const organization = need("organization", text(120));
  const firstName = need("firstName", text(60));
  const lastName = need("lastName", text(60));
  const address = need("address", text(120));
  const city = need("city", text(60));
  const state = need("state", (value) => UFS.has(value.toUpperCase())).toUpperCase();
  const postalCode = need("postalCode", (value) =>
    /^\d{8}$/.test(value.replace(/\D/g, "")),
  ).replace(/\D/g, "");
  const phone = need("phone", (value) => /^55\d{10,11}$/.test(value.replace(/\D/g, ""))).replace(
    /\D/g,
    "",
  );
  const email = need("email", (value) => /^[^\s@<>]{1,64}@[^\s@<>]+\.[a-z]{2,}$/i.test(value));
  if (invalid.length > 0) return { ok: false, invalid };
  return {
    ok: true,
    registrant: {
      cnpj,
      organization,
      firstName,
      lastName,
      address,
      city,
      state,
      postalCode,
      phone,
      email,
      country: "BR",
    },
  };
}

/** "+55.11999999999": the EPP phone format registrars take (country code, a dot, the rest). */
export function eppPhone(phone: string): string {
  return `+${phone.slice(0, 2)}.${phone.slice(2)}`;
}

/** "01310-100": CEP as Registro.br writes it. */
export function formattedCep(postalCode: string): string {
  return `${postalCode.slice(0, 5)}-${postalCode.slice(5)}`;
}
