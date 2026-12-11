import { NextRequest, NextResponse } from "next/server";

const CODE_PATTERN = /^[A-Z0-9_-]{8,64}$/i;

export function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  return params.then(({ code }) => {
    const destination = new URL("/faq-rsvp", request.url);
    if (!CODE_PATTERN.test(code)) return NextResponse.redirect(destination);

    const response = NextResponse.redirect(destination);
    response.cookies.set("wedding_invitation", code.toUpperCase(), {
      httpOnly: true,
      maxAge: 60 * 60 * 24 * 180,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    return response;
  });
}
