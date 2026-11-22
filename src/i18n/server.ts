import { cookies, headers } from "next/headers";
import { cache } from "react";
import { LOCALE_COOKIE, LOCALE_HEADER, defaultLocale, parseLocale, type Locale } from "./config";
import { createTranslate, type Translate } from "./translate";

/** The middleware's header (admin pages) wins, then the cookie; both are unavailable outside a request, as in unit tests. */
export const getLocale = cache(async (): Promise<Locale> => {
  try {
    return parseLocale((await headers()).get(LOCALE_HEADER) ?? (await cookies()).get(LOCALE_COOKIE)?.value);
  } catch {
    return defaultLocale;
  }
});

export async function getT(): Promise<Translate> {
  return createTranslate(await getLocale());
}
