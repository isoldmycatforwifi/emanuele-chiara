import type { Metadata } from "next";
import { FaqRsvpPage } from "@/components/pages/FaqRsvpPage";

export const metadata: Metadata = {
  title: "Conferma presenza",
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <FaqRsvpPage invitationCode={code} locale="it" />;
}
