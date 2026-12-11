import { randomInt } from "node:crypto";
import nextEnv from "@next/env";
import { GoogleAuth } from "google-auth-library";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const sheetId = process.env.GOOGLE_SHEET_ID;
const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
for (const [name, value] of [["GOOGLE_SHEET_ID", sheetId], ["GOOGLE_SERVICE_ACCOUNT_EMAIL", clientEmail], ["GOOGLE_PRIVATE_KEY", privateKey]]) {
  if (!value) throw new Error(`${name} is missing from .env.local`);
}

const auth = new GoogleAuth({
  credentials: { client_email: clientEmail, private_key: privateKey },
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const client = await auth.getClient();
const baseUrl = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}`;
const response = await client.request({
  url: `${baseUrl}/values/${encodeURIComponent("Invitations!B6:M305")}`,
});
const rows = response.data.values ?? [];
const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const existingCodes = new Set(rows.map((row) => String(row[0] ?? "").toUpperCase()).filter(Boolean));

function createCode() {
  let code = "";
  do {
    code = Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join("");
  } while (existingCodes.has(code));
  existingCodes.add(code);
  return code;
}

const updates = [];
let generated = 0;
for (let index = 0; index < rows.length; index += 1) {
  const row = rows[index];
  const sheetRow = index + 6;
  const code = String(row[0] ?? "").trim();
  const invitation = String(row[1] ?? "").trim();
  const language = String(row[2] ?? "").trim().toUpperCase();
  const maxGuests = Number(row[3]);
  const url = String(row[11] ?? "").trim();

  if (!invitation) continue;
  if (!Number.isInteger(maxGuests) || maxGuests < 1) {
    throw new Error(`Invitation row ${sheetRow} needs a valid Max guests value.`);
  }
  if (language !== "IT" && language !== "DE") {
    throw new Error(`Invitation row ${sheetRow} must use IT or DE.`);
  }
  if (!code) {
    updates.push({ range: `Invitations!B${sheetRow}`, values: [[createCode()]] });
    generated += 1;
  }
  if (!url) {
    updates.push({
      range: `Invitations!M${sheetRow}`,
      values: [[`=IF(B${sheetRow}="","",Settings!$C$5&IF(D${sheetRow}="DE",Settings!$C$7,Settings!$C$6)&B${sheetRow})`]],
    });
  }
}

if (updates.length) {
  await client.request({
    method: "POST",
    url: `${baseUrl}/values:batchUpdate`,
    data: { valueInputOption: "USER_ENTERED", data: updates },
  });
}

console.log(`Invitation codes ready. Generated ${generated} new code${generated === 1 ? "" : "s"}.`);
