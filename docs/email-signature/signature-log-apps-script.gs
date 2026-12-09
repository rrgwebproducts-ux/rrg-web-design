/**
 * Roof Racks Galore staff email signature log (Google Apps Script, bound to a Google Sheet).
 *
 * The signature generator (prototypes/email-signature/) sends a record here each time someone
 * copies their signature ("generated") and when they confirm they've installed it ("installed").
 *
 * Setup (once):
 *   1. Make a blank Google Sheet, e.g. "Email Signature Rollout".
 *   2. Extensions → Apps Script, delete what's there, paste this whole file, Save.
 *   3. Pick the function "setup" in the toolbar and click Run (allow the permissions it asks for).
 *      This creates the Log, Staff and Summary tabs.
 *   4. Deploy → New deployment → type "Web app". Execute as: Me. Who has access: Anyone. Deploy.
 *   5. Copy the Web app URL (ends in /exec) and send it to Claude to put in the generator.
 *   6. Paste the staff list into the Staff tab (columns A-D: Name, Email, Store, Area manager).
 *   7. Check it: open the Web app URL with ?test=1 on the end in a browser; a test row should
 *      appear in the Log tab.
 *
 * Changing this script later: Deploy → Manage deployments → pencil → Version: New version → Deploy.
 * That keeps the same URL. (Saving alone does NOT update the live web app, and "New deployment"
 * makes a new URL that the generator doesn't know about.)
 *
 * "Anyone" access is needed so staff can log without signing in. The script only ever appends
 * rows to the Log tab; it never reads anything back out.
 */

const TOKEN = 'rrg-sig-2026';   // must match LOG_TOKEN in the generator; rejects stray posts
const LOG = 'Log', STAFF = 'Staff', SUMMARY = 'Summary';
const STAFF_ROWS = 1000;        // how many staff rows the status formulas cover

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents || '{}');
    if (d.token !== TOKEN) return out({ ok: false, error: 'bad token' });
    const event = d.event === 'installed' ? 'installed' : 'generated';
    const clean = v => String(v || '').slice(0, 200);
    logSheet().appendRow([
      new Date(), event, clean(d.name), clean(d.email).toLowerCase().trim(),
      clean(d.title), clean(d.location), clean(d.country), clean(d.code)
    ]);
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

/**
 * Health check: open the web app URL in a browser.
 *   .../exec          → says whether the script can see its sheet
 *   .../exec?test=1   → also writes a "test" row to the Log tab (delete it afterwards)
 */
function doGet(e) {
  try {
    const sheet = logSheet();
    if (e && e.parameter && e.parameter.test) {
      sheet.appendRow([new Date(), 'test', 'Test row (delete me)', '', '', '', '']);
      return out({ ok: true, message: 'Test row written to the Log tab of "' + SpreadsheetApp.getActive().getName() + '"' });
    }
    return out({ ok: true, message: 'Connected to "' + SpreadsheetApp.getActive().getName() + '"' });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

/** The Log tab; builds all three tabs first if setup() was never run. */
function logSheet() {
  const ss = SpreadsheetApp.getActive();
  if (!ss) throw new Error('This script is not attached to a sheet: open the Google Sheet, then Extensions → Apps Script, and paste it there.');
  if (!ss.getSheetByName(LOG)) setup();
  const log = ss.getSheetByName(LOG);
  // Column H added 2026-12-09 (sheets set up before then don't have its heading yet)
  if (!log.getRange('H1').getValue()) log.getRange('H1').setValue('Tracking code').setFontWeight('bold');
  return log;
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the Apps Script editor: creates and formats the three tabs. */
function setup() {
  const ss = SpreadsheetApp.getActive();
  const tab = name => ss.getSheetByName(name) || ss.insertSheet(name);

  // Log: one row per event, newest at the bottom
  const log = tab(LOG);
  // Tracking code = the utm_term on that person's signature links (<store>-<staff code>), so GA4
  // signature traffic can be matched back to a name here
  log.getRange('A1:H1').setValues([['Date', 'Event', 'Name', 'Email', 'Job title', 'Location', 'Country', 'Tracking code']]);
  log.setFrozenRows(1);
  log.getRange('A:A').setNumberFormat('d mmm yyyy h:mm am/pm');

  // Staff: paste A-D; E-G work out each person's status from the Log (matched on email)
  const staff = tab(STAFF);
  staff.getRange('A1:G1').setValues([['Name', 'Email', 'Store', 'Area manager', 'Generated', 'Installed', 'Status']]);
  staff.setFrozenRows(1);
  const last = STAFF_ROWS + 1;
  staff.getRange('E2').setFormula(
    '=BYROW(B2:B' + last + ',LAMBDA(em,IF(em="","",IFERROR(1/(1/MAXIFS(Log!A:A,Log!D:D,LOWER(TRIM(em)),Log!B:B,"generated")),""))))');
  staff.getRange('F2').setFormula(
    '=BYROW(B2:B' + last + ',LAMBDA(em,IF(em="","",IFERROR(1/(1/MAXIFS(Log!A:A,Log!D:D,LOWER(TRIM(em)),Log!B:B,"installed")),""))))');
  staff.getRange('G2').setFormula(
    '=BYROW(B2:B' + last + ',LAMBDA(em,IF(em="","",IF(COUNTIFS(Log!D:D,LOWER(TRIM(em)),Log!B:B,"installed"),"Installed",IF(COUNTIFS(Log!D:D,LOWER(TRIM(em)),Log!B:B,"generated"),"Generated","Not started")))))');
  staff.getRange('E:F').setNumberFormat('d mmm yyyy');
  const statusRange = staff.getRange('G2:G' + last);
  staff.setConditionalFormatRules([
    rule(statusRange, 'Installed', '#D9EAD3'),
    rule(statusRange, 'Generated', '#FFF2CC'),
    rule(statusRange, 'Not started', '#F4CCCC')
  ]);

  // Summary: per area manager
  const sum = tab(SUMMARY);
  sum.getRange('A1:E1').setValues([['Area manager', 'Staff', 'Installed', 'Generated only', 'Not started']]);
  sum.setFrozenRows(1);
  sum.getRange('A2').setFormula('=SORT(UNIQUE(FILTER(Staff!D2:D,Staff!D2:D<>"")))');
  sum.getRange('B2').setFormula('=BYROW(A2:A,LAMBDA(m,IF(m="","",COUNTIF(Staff!D2:D,m))))');
  sum.getRange('C2').setFormula('=BYROW(A2:A,LAMBDA(m,IF(m="","",COUNTIFS(Staff!D2:D,m,Staff!G2:G,"Installed"))))');
  sum.getRange('D2').setFormula('=BYROW(A2:A,LAMBDA(m,IF(m="","",COUNTIFS(Staff!D2:D,m,Staff!G2:G,"Generated"))))');
  sum.getRange('E2').setFormula('=BYROW(A2:A,LAMBDA(m,IF(m="","",COUNTIFS(Staff!D2:D,m,Staff!G2:G,"Not started"))))');

  [log, staff, sum].forEach(s => s.getRange('1:1').setFontWeight('bold'));
  const blank = ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0) ss.deleteSheet(blank);
  try { ss.setActiveSheet(staff); } catch (e) {}   // no active view when called from the web app
}

function rule(range, text, colour) {
  return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(text).setBackground(colour).setRanges([range]).build();
}
