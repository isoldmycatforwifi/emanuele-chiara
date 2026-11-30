import { notFound } from "next/navigation";
import { isEnabledTranslatedLocale, type EnabledTranslatedLocale } from "@/lib/i18n";

export type LocalizedPageProps = {
  params: Promise<{ locale: string }>;
};

export async function getRouteLocale(
  params: LocalizedPageProps["params"],
): Promise<EnabledTranslatedLocale> {
  const { locale } = await params;
  if (!isEnabledTranslatedLocale(locale)) notFound();
  return locale;
}
