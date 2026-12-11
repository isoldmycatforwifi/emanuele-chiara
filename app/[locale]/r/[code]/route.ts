import { NextRequest, NextResponse } from "next/server";
import { isEnabledTranslatedLocale } from "@/lib/i18n";

const CODE_PATTERN = /^[A-Z0-9_-]{8,64}$/i;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ locale: string; code: string }> },
) {
  const { locale, code } = await params;
  const destination = new URL(
    isEnabledTranslatedLocale(locale) ? `/${locale}/faq-rsvp` : "/faq-rsvp",
    request.url,
  );
  if (!isEnabledTranslatedLocale(locale) || !CODE_PATTERN.test(code)) {
    return NextResponse.redirect(destination);
  }

  const response = NextResponse.redirect(destination);
  response.cookies.set("wedding_invitation", code.toUpperCase(), {
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 180,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
