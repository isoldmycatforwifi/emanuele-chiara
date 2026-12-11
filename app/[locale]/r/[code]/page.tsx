import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FaqRsvpPage } from "@/components/pages/FaqRsvpPage";
import { getDictionary, isEnabledTranslatedLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string; code: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isEnabledTranslatedLocale(locale)) return {};
  return {
    title: getDictionary(locale).rsvp.title,
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: { params: Promise<{ locale: string; code: string }> }) {
  const { locale, code } = await params;
  if (!isEnabledTranslatedLocale(locale)) notFound();
  return <FaqRsvpPage invitationCode={code} locale={locale} />;
}
