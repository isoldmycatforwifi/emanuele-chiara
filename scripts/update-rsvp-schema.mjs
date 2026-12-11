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
  if (!value) throw new Error(`${name} is missing from .env.local`);
}

const oldHeaders = [
  "Code",
  "Invitation",
  "Language",
  "Max guests",
  "Status",
  "Guest names",
  "Children",
  "Room",
  "Message",
  "Updated",
  "URL",
];

const newHeaders = [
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

const auth = new GoogleAuth({
  credentials: { client_email: clientEmail, private_key: privateKey },
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const client = await auth.getClient();
const baseUrl = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}`;

const metadata = await client.request({
  url: `${baseUrl}?fields=sheets.properties`,
});
const invitationsSheet = metadata.data.sheets?.find(
  (sheet) => sheet.properties?.title === "Invitations",
);
const invitationsSheetId = invitationsSheet?.properties?.sheetId;
if (invitationsSheetId === undefined) {
  throw new Error('The spreadsheet does not contain a sheet named "Invitations".');
}

const current = await client.request({
  url: `${baseUrl}/values/${encodeURIComponent("Invitations!B5:M105")}`,
});
const rows = current.data.values ?? [];
const currentHeaders = rows[0] ?? [];

if (JSON.stringify(currentHeaders) === JSON.stringify(newHeaders)) {
  console.log("RSVP sheet schema is already current.");
  process.exit(0);
}

if (JSON.stringify(currentHeaders.slice(0, oldHeaders.length)) !== JSON.stringify(oldHeaders)) {
  throw new Error("The Invitations header has changed. No spreadsheet changes were made.");
}

const oldChildrenValues = rows.slice(1).map((row) => {
  const value = String(row[6] ?? "").toLowerCase();
  if (value === "yes") return [1];
  if (value === "no") return [0];
  return [""];
});

await client.request({
  method: "POST",
  url: `${baseUrl}:batchUpdate`,
  data: {
    requests: [
      {
        insertDimension: {
          range: {
            sheetId: invitationsSheetId,
            dimension: "COLUMNS",
            startIndex: 8,
            endIndex: 9,
          },
          inheritFromBefore: true,
        },
      },
      {
        setDataValidation: {
          range: {
            sheetId: invitationsSheetId,
            startRowIndex: 5,
            endRowIndex: 105,
            startColumnIndex: 7,
            endColumnIndex: 8,
          },
          rule: {
            condition: {
              type: "NUMBER_BETWEEN",
              values: [{ userEnteredValue: "0" }, { userEnteredValue: "10" }],
            },
            strict: true,
            showCustomUi: true,
          },
        },
      },
    ],
  },
});

const valueUpdates = [
  {
    range: "Invitations!B5:M5",
    values: [newHeaders],
  },
];
if (oldChildrenValues.length > 0) {
  valueUpdates.push({
    range: `Invitations!H6:H${oldChildrenValues.length + 5}`,
    values: oldChildrenValues,
  });
}

await client.request({
  method: "POST",
  url: `${baseUrl}/values:batchUpdate`,
  data: {
    valueInputOption: "USER_ENTERED",
    data: valueUpdates,
  },
});

console.log("RSVP sheet schema updated: children count and children details are now separate columns.");
