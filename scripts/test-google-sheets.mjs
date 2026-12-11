import nextEnv from "@next/env";
import { GoogleAuth } from "google-auth-library";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const sheetId = process.env.GOOGLE_SHEET_ID;
const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");

for (const [name, value] of [
  ["GOOGLE_SHEET_ID", sheetId],
  ["GOOGLE_SERVICE_ACCOUNT_EMAIL", clientEmail],
  ["GOOGLE_PRIVATE_KEY", privateKey],
]) {
  if (!value) {
    throw new Error(`${name} is missing from .env.local`);
  }
}

const auth = new GoogleAuth({
  credentials: {
    client_email: clientEmail,
    private_key: privateKey,
  },
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});

const client = await auth.getClient();
const range = encodeURIComponent("Invitations!B5:M6");
const response = await client.request({
  url: `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}`,
});

const expectedHeaders = [
  "Code",
  "Invitation",
  "Language",
  "Max guests",
  "Status",
  "Guest names",
  "Children count",
  "Children details",
  "Room",
  "Message",
  "Updated",
  "URL",
];

const headers = response.data.values?.[0] ?? [];
if (JSON.stringify(headers) !== JSON.stringify(expectedHeaders)) {
  throw new Error(
    "The Invitations headers do not match the website schema. Do not edit the header row.",
  );
}

console.log(`Google Sheets connection OK. Verified ${headers.length} Invitations columns.`);
