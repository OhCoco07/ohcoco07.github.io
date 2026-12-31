// Paste into your Google Sheet: Extensions > Apps Script
const SHEET_NAME = "Orders";

// Keep these the same as config.js
const PRICES = { "oreo-crunch": 35, "brownie-overload": 35, "snick-treat": 35,
  "nutty-affair": 35 };

// Cups of each flavour in every item: [Oreo, Brownie, Snick, Nutty]
const CUPS = { "oreo-crunch": [1,0,0,0], "brownie-overload": [0,1,0,0], "snick-treat": [0,0,1,0],
  "nutty-affair": [0,0,0,1] };

const MAX_PACKAGING_BOXES = 80;

const HEADERS = ["Order Date", "Full Name", "Oreo Crunch Qty",
  "Brownie Overload Qty", "Snick Treat Qty", "Nutty Affair Qty", "Total Pieces",
  "Boxes", "Order Total", "Payment Mode"];
const PREVIOUS_HEADERS = ["Order Date", "Full Name", "Oreo Crunch Qty",
  "Brownie Overload Qty", "Snick Treat Qty", "Nutty Affair Qty", "Total Pieces",
  "Boxes", "Payment Mode"];

const clean = (s) => String(s).replace(/\s+/g, " ").trim();

// Stops typed text from being run as a spreadsheet formula
function safe(value, max) {
  const s = String(value || "").trim().slice(0, max);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function orderSheet() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  if (!book) throw new Error("No spreadsheet is linked to this Apps Script project.");
  const sheet = book.getSheetByName(SHEET_NAME) || book.insertSheet(SHEET_NAME);
  const lastColumn = sheet.getLastColumn();
  const currentHeaders = lastColumn ? sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(clean) : [];
  if (currentHeaders.length === PREVIOUS_HEADERS.length &&
      PREVIOUS_HEADERS.every((header, i) => currentHeaders[i] === clean(header))) {
    const orderTotalColumn = HEADERS.indexOf("Order Total") + 1;
    sheet.insertColumnBefore(orderTotalColumn);
    sheet.getRange(1, orderTotalColumn).setValue("Order Total").setFontWeight("bold");
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const rows = sheet.getRange(2, 1, lastRow - 1, HEADERS.length - 1).getValues();
      const totals = rows.map((row) => {
        if (!String(row[1] || "").trim()) return [""];
        return [row[2] * PRICES["oreo-crunch"] + row[3] * PRICES["brownie-overload"] +
          row[4] * PRICES["snick-treat"] + row[5] * PRICES["nutty-affair"]];
      });
      sheet.getRange(2, orderTotalColumn, totals.length, 1)
        .setValues(totals).setNumberFormat('"₹"#,##0');
    }
  } else if (currentHeaders.length !== HEADERS.length ||
      HEADERS.some((header, i) => currentHeaders[i] !== clean(header))) {
    sheet.clear();
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// Run this once from the editor
function setup() {
  orderSheet();
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const d = JSON.parse(e.postData.contents);
    if (d.website) throw new Error("spam");
    if (!/^OC[A-Z0-9]{6,20}$/.test(d.id)) throw new Error("bad id");
    let packagingBoxes = 0;
    if (d.packagingBoxes !== undefined) {
      packagingBoxes = Number(d.packagingBoxes);
      if (!Number.isInteger(packagingBoxes) || packagingBoxes < 0 || packagingBoxes > MAX_PACKAGING_BOXES) {
        throw new Error("bad box count");
      }
    } else if (d.packagingBox !== undefined) {
      if (typeof d.packagingBox !== "boolean") throw new Error("bad box");
      packagingBoxes = d.packagingBox ? 1 : 0;
    }
    if (clean(d.name || "").length < 2) throw new Error("missing name");
    if (!["Cash", "Online"].includes(d.paymentMode)) throw new Error("bad payment mode");
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d.orderDate || ""));
    if (!dateMatch) throw new Error("bad order date");
    const orderDate = new Date(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3]), 12);
    if (orderDate.getFullYear() !== Number(dateMatch[1]) ||
        orderDate.getMonth() !== Number(dateMatch[2]) - 1 ||
        orderDate.getDate() !== Number(dateMatch[3])) throw new Error("bad order date");

    const qty = [0, 0, 0, 0];
    let total = 0, boxes = 0;
    (d.lines || []).forEach((l) => {
      const n = Number(l.qty);
      if (!CUPS[l.id] || !Number.isInteger(n) || n < 1 || n > 20) throw new Error("bad item");
      CUPS[l.id].forEach((c, i) => (qty[i] += c * n));
      total += PRICES[l.id] * n;
      if (l.id === "signature-four" || l.id === "party-pack") boxes += n;
    });
    boxes += packagingBoxes;
    const pieces = qty.reduce((a, b) => a + b, 0);
    if (!pieces) throw new Error("empty order");

    const sheet = orderSheet();
    const data = sheet.getDataRange().getValues();
    const head = data[0].map(clean);
    const column = (name) => {
      const i = head.indexOf(clean(name));
      if (i < 0) throw new Error("Missing column: " + name);
      return i;
    };
    HEADERS.forEach(column);

    // Same order sent twice (bad network): don't add it again
    const dateCol = column("Order Date") + 1;
    if (data.length > 1) {
      const dateNotes = sheet.getRange(2, dateCol, data.length - 1, 1).getNotes();
      if (dateNotes.some((r) => r[0] === "Ref " + d.id)) return reply({ ok: true, total: total });
    }

    const values = {
      "Order Date": orderDate,
      "Full Name": safe(d.name, 80),
      "Oreo Crunch Qty": qty[0],
      "Brownie Overload Qty": qty[1],
      "Snick Treat Qty": qty[2],
      "Nutty Affair Qty": qty[3],
      "Total Pieces": pieces,
      "Boxes": boxes,
      "Order Total": total,
      "Payment Mode": d.paymentMode
    };

    // First row with no customer name
    const nameCol = column("Full Name");
    let row = 1;
    while (row < data.length && data[row][nameCol] !== "") row++;
    row++; // sheet rows start at 1

    Object.keys(values).forEach((name) => sheet.getRange(row, column(name) + 1).setValue(values[name]));
    sheet.getRange(row, column("Order Total") + 1).setNumberFormat('"₹"#,##0');
    sheet.getRange(row, dateCol).setNote("Ref " + d.id);
    return reply({ ok: true, total: total });
  } catch (err) {
    return reply({ ok: false, error: String(err.message || err) });
  } finally {
    lock.releaseLock();
  }
}
