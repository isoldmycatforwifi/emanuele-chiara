import { NextRequest, NextResponse } from "next/server";
import {
  findInvitation,
  saveInvitationResponse,
  type ChildDetails,
  type RsvpResponse,
} from "@/lib/rsvp-sheet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 20_000;
const MAX_NAME_LENGTH = 100;
const MAX_MESSAGE_LENGTH = 1_000;
const CODE_PATTERN = /^[A-Z0-9_-]{8,64}$/i;

function apiResponse(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function validCode(code: string) {
  return CODE_PATTERN.test(code);
}

function cleanName(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  return name && name.length <= MAX_NAME_LENGTH ? name : null;
}

function parseAdultNames(value: unknown) {
  if (!Array.isArray(value) || value.length > 10) return null;
  const names = value.map(cleanName);
  return names.every((name): name is string => Boolean(name)) ? names : null;
}

function parseChildren(value: unknown): ChildDetails[] | null {
  if (!Array.isArray(value) || value.length > 10) return null;

  const children = value.map((item) => {
    if (!item || typeof item !== "object") return null;
    const candidate = item as Record<string, unknown>;
    const name = cleanName(candidate.name);
    const age = candidate.age;
    return name && Number.isInteger(age) && Number(age) >= 0 && Number(age) <= 17
      ? { name, age: Number(age) }
      : null;
  });

  return children.every((child): child is ChildDetails => Boolean(child)) ? children : null;
}

function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  return !origin || origin === request.nextUrl.origin;
}

type RouteContext = {
  params: Promise<{ code: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  const { code } = await context.params;
  if (!validCode(code)) return apiResponse({ error: "invalid_invitation" }, 404);

  try {
    const invitation = await findInvitation(code);
    if (!invitation) return apiResponse({ error: "invalid_invitation" }, 404);

    const response = apiResponse({
      invitation: invitation.invitation,
      language: invitation.language,
      maxGuests: invitation.maxGuests,
      response: {
        status: invitation.status,
        adultNames: invitation.adultNames,
        children: invitation.children,
        needsRoom: invitation.needsRoom,
        message: invitation.message,
      },
    });
    response.cookies.set("wedding_invitation", code.toUpperCase(), {
      httpOnly: true,
      maxAge: 60 * 60 * 24 * 180,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    return response;
  } catch (error) {
    console.error("RSVP lookup failed", error instanceof Error ? error.message : "Unknown error");
    return apiResponse({ error: "service_unavailable" }, 503);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { code } = await context.params;
  if (!validCode(code)) return apiResponse({ error: "invalid_invitation" }, 404);
  if (!isSameOrigin(request)) return apiResponse({ error: "forbidden" }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiResponse({ error: "invalid_content_type" }, 415);
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return apiResponse({ error: "request_too_large" }, 413);
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return apiResponse({ error: "invalid_response" }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return apiResponse({ error: "invalid_response" }, 400);
  }

  if (typeof body.attending !== "boolean") {
    return apiResponse({ error: "invalid_response" }, 400);
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (message.length > MAX_MESSAGE_LENGTH) {
    return apiResponse({ error: "message_too_long" }, 400);
  }

  const response: RsvpResponse = {
    attending: body.attending,
    adultNames: [],
    children: [],
    needsRoom: null,
    message,
  };

  if (body.attending) {
    const adultNames = parseAdultNames(body.adultNames);
    const children = parseChildren(body.children);
    if (!adultNames?.length || children === null || typeof body.needsRoom !== "boolean") {
      return apiResponse({ error: "invalid_response" }, 400);
    }
    response.adultNames = adultNames;
    response.children = children;
    response.needsRoom = body.needsRoom;
  }

  try {
    const invitation = await findInvitation(code);
    if (!invitation) return apiResponse({ error: "invalid_invitation" }, 404);

    const guestTotal = response.adultNames.length + response.children.length;
    if (response.attending && guestTotal > invitation.maxGuests) {
      return apiResponse(
        { error: "guest_limit_exceeded", maxGuests: invitation.maxGuests },
        400,
      );
    }

    await saveInvitationResponse(invitation, response);
    return apiResponse({ ok: true, status: response.attending ? "accepted" : "declined" });
  } catch (error) {
    console.error("RSVP submission failed", error instanceof Error ? error.message : "Unknown error");
    return apiResponse({ error: "service_unavailable" }, 503);
  }
}
