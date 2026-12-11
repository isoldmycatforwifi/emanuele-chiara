import type { Metadata } from "next";
import { cookies } from "next/headers";
import { FaqRsvpPage } from "@/components/pages/FaqRsvpPage";
import { getDictionary } from "@/lib/i18n";
import { getPageMetadata } from "@/lib/metadata";

const copy = getDictionary("it").faqPage;
export const metadata: Metadata = getPageMetadata("it", "/faq-rsvp", copy.metaTitle, copy.description);

export default async function Page() {
  const invitationCode = (await cookies()).get("wedding_invitation")?.value;
  return <FaqRsvpPage invitationCode={invitationCode} locale="it" />;
}
