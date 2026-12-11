import "server-only";

import { GoogleAuth } from "google-auth-library";

const SHEET_NAME = "Invitations";
const READ_RANGE = `${SHEET_NAME}!B6:M`;
const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

type SheetsValuesResponse = {
  values?: unknown[][];
};

export type ChildDetails = {
  name: string;
  age: number;
};

export type InvitationRecord = {
  rowNumber: number;
  code: string;
  invitation: string;
  language: string;
  maxGuests: number;
  status: "pending" | "accepted" | "declined";
  adultNames: string[];
  children: ChildDetails[];
  needsRoom: boolean | null;
  message: string;
};

export type RsvpResponse = {
  attending: boolean;
  adultNames: string[];
  children: ChildDetails[];
  needsRoom: boolean | null;
  message: string;
};

let auth: GoogleAuth | undefined;

function requiredEnvironmentValue(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing server configuration: ${name}`);
  return value;
}

function getSheetId() {
  return requiredEnvironmentValue("GOOGLE_SHEET_ID");
}

function getAuth() {
  if (auth) return auth;

  auth = new GoogleAuth({
    credentials: {
      client_email: requiredEnvironmentValue("GOOGLE_SERVICE_ACCOUNT_EMAIL"),
      private_key: requiredEnvironmentValue("GOOGLE_PRIVATE_KEY").replace(/\\n/g, "\n"),
    },
    scopes: [SHEETS_SCOPE],
  });

  return auth;
}

function cell(row: unknown[], index: number) {
  const value = row[index];
  return value === undefined || value === null ? "" : String(value).trim();
}

function parseChildren(value: string): ChildDetails[] {
  if (!value) return [];

  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];

    return parsed.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const candidate = item as Record<string, unknown>;
      const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
      const age = typeof candidate.age === "number" ? candidate.age : Number.NaN;
      return name && Number.isInteger(age) && age >= 0 && age <= 17 ? [{ name, age }] : [];
    });
  } catch {
    return [];
  }
}

function parseStatus(value: string): InvitationRecord["status"] {
  return value === "accepted" || value === "declined" ? value : "pending";
}

function normalizeCode(value: string) {
  return value.trim().toUpperCase();
}

export async function findInvitation(code: string): Promise<InvitationRecord | null> {
  const client = await getAuth().getClient();
  const response = await client.request<SheetsValuesResponse>({
    url: `https://sheets.googleapis.com/v4/spreadsheets/${getSheetId()}/values/${encodeURIComponent(READ_RANGE)}`,
  });
  const rows = response.data.values ?? [];
  const normalizedCode = normalizeCode(code);
  const index = rows.findIndex((row) => normalizeCode(cell(row, 0)) === normalizedCode);

  if (index < 0) return null;

  const row = rows[index];
  const maxGuests = Number(cell(row, 3));

  return {
    rowNumber: index + 6,
    code: cell(row, 0),
    invitation: cell(row, 1),
    language: cell(row, 2),
    maxGuests: Number.isInteger(maxGuests) && maxGuests > 0 ? maxGuests : 1,
    status: parseStatus(cell(row, 4)),
    adultNames: cell(row, 5)
      .split(";")
      .map((name) => name.trim())
      .filter(Boolean),
    children: parseChildren(cell(row, 7)),
    needsRoom: cell(row, 8) === "yes" ? true : cell(row, 8) === "no" ? false : null,
    message: cell(row, 9),
  };
}

export async function saveInvitationResponse(invitation: InvitationRecord, response: RsvpResponse) {
  const client = await getAuth().getClient();
  const status = response.attending ? "accepted" : "declined";
  const values = response.attending
    ? [
        status,
        response.adultNames.join("; "),
        response.children.length,
        JSON.stringify(response.children),
        response.needsRoom ? "yes" : "no",
        response.message,
        new Date().toISOString(),
      ]
    : [status, "", 0, "[]", "", response.message, new Date().toISOString()];
  const range = `${SHEET_NAME}!F${invitation.rowNumber}:L${invitation.rowNumber}`;

  await client.request({
    method: "PUT",
    url: `https://sheets.googleapis.com/v4/spreadsheets/${getSheetId()}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
    data: {
      range,
      majorDimension: "ROWS",
      values: [values],
    },
  });
}
