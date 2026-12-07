/**
 * GDLA membership automation (Google Apps Script, bound to the Form's response Sheet).
 *
 * What it does — the only thing the team does by hand is tick one checkbox:
 *   1. A member applies with the Google Form → a row appears in the response Sheet.
 *   2. Once the transfer is confirmed, a team member ticks "입금확인" in that row.
 *   3. This script then, automatically:
 *        - issues a unique Member ID (YYYY-NNNN, counting up per year),
 *        - sets "Valid until" (confirmation date + 1 year − 1 day),
 *        - makes the membership card PNG from the Google Slides template
 *          (fills in {{NAME}}, {{MEMBER_ID}}, {{VALID_UNTIL}}),
 *        - emails the welcome mail with the card attached,
 *        - writes Member ID / Valid until / sent time back into the row.
 *   A row that already has a Member ID is never sent twice by the checkbox; use the
 *   "GDLA 회원" menu → "선택한 행 회원증 다시 보내기" to resend on purpose.
 *
 * Setup: see README.md next to this file (≈10 minutes, once).
 */

const CONFIG = {
  // Google Slides membership-card template (the ID in its URL: /presentation/d/<ID>/edit).
  CARD_TEMPLATE_ID: 'PASTE_TEMPLATE_ID_HERE',
  // Sender shown to members. FROM_ALIAS is only used if this Google account can send as it
  // (Gmail → Settings → Accounts → "Send mail as"); otherwise mail goes from the account itself.
  SENDER_NAME: 'Global Design Leadership Association',
  FROM_ALIAS: 'membership@globaldesignleadership.org',
  REPLY_TO: 'membership@globaldesignleadership.org',
  // Response-sheet tab name. Leave '' to use the first tab.
  SHEET_NAME: '',
  // Columns this script adds/uses on the right of the responses.
  COL_CONFIRM: '입금확인',
  COL_MEMBER_ID: 'Member ID',
  COL_VALID_UNTIL: 'Valid until',
  COL_STATUS: '메일 발송',
  // How the applicant's name / email columns are recognised (form question titles).
  // The form is bilingual, so both English and Korean titles are matched; the first
  // non-empty match in the row wins.
  NAME_HEADER: /(^|\b)(full\s*)?name\b|성명|이름/i,
  NAME_HEADER_EXCLUDE: /company|organi[sz]ation|school|소속|회사|기관|학교/i,
  // Only headers that START with Email/이메일 ("Email Address", "이메일 주소") — consent
  // questions mention "name, email…" in their text and must not be picked up.
  EMAIL_HEADER: /^\s*(e-?mail|이메일)/i,
  TIMEZONE: 'Asia/Seoul',
};

/* ─────────────────────────── menu & one-time setup ─────────────────────────── */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('GDLA 회원')
    .addItem('최초 설정 (1회)', 'setup')
    .addItem('선택한 행 회원증 다시 보내기', 'resendSelectedRow')
    .addItem('회원증 미리보기 (내 메일로)', 'sendPreviewToMe')
    .addToUi();
}

/** Adds the four team columns and installs the edit trigger. Safe to run again. */
function setup() {
  const sheet = getSheet_();
  const headers = getHeaders_(sheet);
  [CONFIG.COL_CONFIRM, CONFIG.COL_MEMBER_ID, CONFIG.COL_VALID_UNTIL, CONFIG.COL_STATUS].forEach((h) => {
    if (headers.indexOf(h) === -1) {
      const col = sheet.getLastColumn() + 1;
      sheet.getRange(1, col).setValue(h).setFontWeight('bold');
      headers.push(h);
    }
  });
  // Checkboxes for every row (existing and future) in the confirm column.
  const confirmCol = headers.indexOf(CONFIG.COL_CONFIRM) + 1;
  sheet.getRange(2, confirmCol, sheet.getMaxRows() - 1, 1).insertCheckboxes();

  // Installable trigger (a simple onEdit can't send mail or open other files).
  const ssId = SpreadsheetApp.getActive().getId();
  const exists = ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === 'onConfirmEdit');
  if (!exists) ScriptApp.newTrigger('onConfirmEdit').forSpreadsheet(ssId).onEdit().create();

  checkTemplate_();
  notify_('설정 완료',
    '입금이 확인되면 그 행의 "' + CONFIG.COL_CONFIRM + '" 체크박스를 누르세요.\n' +
    'Member ID 발급 · 회원증 생성 · 환영 메일 발송이 자동으로 진행돼요.');
}

/* ─────────────────────────── trigger ─────────────────────────── */

function onConfirmEdit(e) {
  const range = e && e.range;
  if (!range) return;
  const sheet = range.getSheet();
  if (sheet.getName() !== getSheet_().getName()) return;
  const headers = getHeaders_(sheet);
  const confirmCol = headers.indexOf(CONFIG.COL_CONFIRM) + 1;
  if (!confirmCol || range.getColumn() > confirmCol || range.getLastColumn() < confirmCol) return;
  for (let r = range.getRow(); r <= range.getLastRow(); r++) {
    if (r < 2) continue;
    if (sheet.getRange(r, confirmCol).getValue() === true) processRow_(sheet, r, false);
  }
}

function resendSelectedRow() {
  const sheet = getSheet_();
  const row = sheet.getActiveRange().getRow();
  if (row < 2) return notify_('행 선택 필요', '회원 행을 하나 선택한 뒤 다시 실행해 주세요.');
  processRow_(sheet, row, true);
}

/**
 * Sends the card to every row that is ticked "입금확인" but has no "발송 …" status yet
 * (e.g. rows that failed earlier). Run it from the Apps Script editor (▷ 실행) when the
 * Sheet menu isn't available. Rows already sent are skipped, so it's safe to run again.
 */
function sendPendingCheckedRows() {
  const sheet = getSheet_();
  const headers = getHeaders_(sheet);
  const confirmCol = headers.indexOf(CONFIG.COL_CONFIRM) + 1;
  const statusCol = headers.indexOf(CONFIG.COL_STATUS) + 1;
  if (!confirmCol || !statusCol) return notify_('설정 필요', '먼저 setup 을 실행해 주세요.');
  const last = sheet.getLastRow();
  let sent = 0;
  for (let r = 2; r <= last; r++) {
    const ticked = sheet.getRange(r, confirmCol).getValue() === true;
    const status = String(sheet.getRange(r, statusCol).getValue() || '');
    if (ticked && !/발송/.test(status)) { processRow_(sheet, r, true); sent++; }
  }
  notify_('발송 처리', '체크됐지만 아직 발송되지 않은 ' + sent + '개 행을 처리했어요. "메일 발송" 열에서 결과를 확인하세요.');
}

/** Sends a sample card + mail to the signed-in account — for checking the template. */
function sendPreviewToMe() {
  const me = Session.getActiveUser().getEmail();
  const card = makeCardPng_('Cathy Lee', '2026-0001', 'December 6, 2027');
  sendWelcomeMail_(me, 'Cathy Lee', '2026-0001', 'December 6, 2027', card);
  notify_('미리보기 발송', '미리보기 메일을 ' + me + ' 로 보냈어요.');
}

/* ─────────────────────────── core ─────────────────────────── */

function processRow_(sheet, row, isResend) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000); // two people ticking at once must not get the same Member ID
  try {
    const headers = getHeaders_(sheet);
    const col = (name) => headers.indexOf(name) + 1;
    const values = sheet.getRange(row, 1, 1, headers.length).getValues()[0];

    let memberId = String(values[col(CONFIG.COL_MEMBER_ID) - 1] || '').trim();
    if (memberId && !isResend) return; // already issued & mailed — never double-send

    const name = findName_(headers, values);
    const email = findEmail_(headers, values);
    if (!name || !email) {
      sheet.getRange(row, col(CONFIG.COL_STATUS)).setValue('오류: 이름 또는 이메일 열을 찾지 못했어요');
      return;
    }

    let validUntil = String(values[col(CONFIG.COL_VALID_UNTIL) - 1] || '').trim();
    if (!memberId) {
      const today = new Date();
      memberId = nextMemberId_(sheet, col(CONFIG.COL_MEMBER_ID), today);
      const until = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate() - 1);
      validUntil = formatDate_(until);
      sheet.getRange(row, col(CONFIG.COL_MEMBER_ID)).setValue(memberId);
      sheet.getRange(row, col(CONFIG.COL_VALID_UNTIL)).setValue(validUntil);
      SpreadsheetApp.flush();
    }

    try {
      const card = makeCardPng_(name, memberId, validUntil);
      sendWelcomeMail_(email, name, memberId, validUntil, card);
      const stamp = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm');
      sheet.getRange(row, col(CONFIG.COL_STATUS)).setValue((isResend ? '재발송 ' : '발송 ') + stamp);
    } catch (err) {
      sheet.getRange(row, col(CONFIG.COL_STATUS)).setValue('오류: ' + err.message);
    }
  } finally {
    lock.releaseLock();
  }
}

/** YYYY-NNNN — next number for this year, after the highest one already in the sheet. */
function nextMemberId_(sheet, idCol, date) {
  const year = String(date.getFullYear());
  const last = sheet.getLastRow();
  let max = 0;
  if (last >= 2) {
    sheet.getRange(2, idCol, last - 1, 1).getValues().forEach(([v]) => {
      const m = String(v).match(/^(\d{4})-(\d{4})$/);
      if (m && m[1] === year) max = Math.max(max, Number(m[2]));
    });
  }
  return year + '-' + String(max + 1).padStart(4, '0');
}

/** Copies the Slides template, fills it in, exports slide 1 as PNG, deletes the copy. */
function makeCardPng_(name, memberId, validUntil) {
  const copy = DriveApp.getFileById(CONFIG.CARD_TEMPLATE_ID).makeCopy('tmp-card-' + memberId);
  try {
    const deck = SlidesApp.openById(copy.getId());
    deck.replaceAllText('{{NAME}}', name);
    deck.replaceAllText('{{MEMBER_ID}}', memberId);
    deck.replaceAllText('{{VALID_UNTIL}}', validUntil);
    const pageId = deck.getSlides()[0].getObjectId();
    deck.saveAndClose();
    const url = 'https://docs.google.com/presentation/d/' + copy.getId() + '/export/png?pageid=' + pageId;
    const res = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
    const safeName = name.replace(/[^\p{L}\p{N}]+/gu, '');
    return res.getBlob().setName('Membership_Card_' + (safeName || memberId) + '.png');
  } finally {
    copy.setTrashed(true);
  }
}

function sendWelcomeMail_(to, name, memberId, validUntil, cardBlob) {
  const subject = 'Welcome to the Global Design Leadership Association';
  const plain = [
    'Dear ' + name + ',',
    '',
    'Welcome to the Global Design Leadership Association. Your membership payment has been confirmed and your membership is now active.',
    '',
    'Your membership details are below. Please keep this email for your records.',
    '',
    'Global Design Leadership Association',
    'Name: ' + name,
    'Member ID: ' + memberId,
    'Valid until: ' + validUntil,
    '',
    'If you have any questions, simply reply to this email.',
    '',
    'Best regards,',
    'Secretary General',
    'Global Design Leadership Association',
  ].join('\n');
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html =
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#111;">' +
    '<p>Dear ' + esc(name) + ',</p>' +
    '<p>Welcome to the Global Design Leadership Association. Your membership payment has been confirmed and your membership is now active.</p>' +
    '<p>Your membership details are below. Please keep this email for your records.</p>' +
    '<p><strong>Global Design Leadership Association</strong><br>' +
    'Name: ' + esc(name) + '<br>' +
    'Member ID: <strong>' + esc(memberId) + '</strong><br>' +
    'Valid until: ' + esc(validUntil) + '</p>' +
    '<p>If you have any questions, simply reply to this email.</p>' +
    '<p>Best regards,<br>Secretary General<br>Global Design Leadership Association</p>' +
    '</div>';
  const options = { htmlBody: html, attachments: [cardBlob], name: CONFIG.SENDER_NAME };
  if (CONFIG.REPLY_TO) options.replyTo = CONFIG.REPLY_TO;
  // Try the FROM_ALIAS sender first; if this account isn't allowed to send as it, Gmail
  // rejects the call and the mail goes from the account itself. (Reading the account's
  // alias list up front needs the Gmail-settings permission, which Workspace accounts
  // often can't grant to an unverified script — that caused an approval loop.)
  const me = Session.getEffectiveUser().getEmail();
  if (CONFIG.FROM_ALIAS && CONFIG.FROM_ALIAS.toLowerCase() !== String(me).toLowerCase()) {
    try {
      GmailApp.sendEmail(to, subject, plain, Object.assign({}, options, { from: CONFIG.FROM_ALIAS }));
      return;
    } catch (e) {
      // not an alias of this account — fall through and send as the account itself
    }
  }
  GmailApp.sendEmail(to, subject, plain, options);
}

/* ─────────────────────────── helpers ─────────────────────────── */

/**
 * Pop-up in the Sheet when run from the "GDLA 회원" menu; when run from the Apps Script
 * editor (▷ 실행) there is no Sheet UI, so the message goes to the 실행 로그 instead.
 */
function notify_(title, message) {
  try {
    SpreadsheetApp.getUi().alert(title, message, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {
    Logger.log(title + ' — ' + message);
  }
}

function getSheet_() {
  const ss = SpreadsheetApp.getActive();
  return CONFIG.SHEET_NAME ? ss.getSheetByName(CONFIG.SHEET_NAME) : ss.getSheets()[0];
}

function getHeaders_(sheet) {
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map((h) => String(h).trim());
}

/**
 * Applicant's full name. The form asks "First Name" + "Last Name" (English) — those are
 * joined as "First Last"; a Korean 성 + 이름 pair is joined without a space (홍길동). Falls
 * back to a single name question (Name / Full name / 성명 / 이름).
 */
function findName_(headers, values) {
  const first = findValue_(headers, values, /first\s*name|given\s*name/i);
  const last = findValue_(headers, values, /last\s*name|family\s*name|surname/i);
  if (first || last) return [first, last].filter(Boolean).join(' ');
  const surnameKo = findValue_(headers, values, /^\s*성\s*(\(|$)/);
  const givenKo = findValue_(headers, values, /^\s*이름\s*(\(|$)/);
  if (surnameKo && givenKo) return surnameKo + givenKo;
  return findValue_(headers, values, CONFIG.NAME_HEADER, CONFIG.NAME_HEADER_EXCLUDE);
}

/** Applicant's email: first cell under an Email/이메일 header that actually looks like one. */
function findEmail_(headers, values) {
  for (let i = 0; i < headers.length; i++) {
    if (!CONFIG.EMAIL_HEADER.test(headers[i])) continue;
    const v = String(values[i] || '').trim();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return v;
  }
  return '';
}

/** First non-empty cell whose header matches `re` (and not `exclude`). */
function findValue_(headers, values, re, exclude) {
  for (let i = 0; i < headers.length; i++) {
    if (!re.test(headers[i]) || (exclude && exclude.test(headers[i]))) continue;
    const v = String(values[i] || '').trim();
    if (v) return v;
  }
  return '';
}

function formatDate_(d) {
  return Utilities.formatDate(d, CONFIG.TIMEZONE, 'MMMM d, yyyy'); // e.g. December 6, 2027
}

function checkTemplate_() {
  if (!CONFIG.CARD_TEMPLATE_ID || CONFIG.CARD_TEMPLATE_ID.indexOf('PASTE_') === 0) {
    throw new Error('CONFIG.CARD_TEMPLATE_ID 에 회원증 Google Slides 템플릿 ID를 넣어주세요 (README 2단계).');
  }
  DriveApp.getFileById(CONFIG.CARD_TEMPLATE_ID); // throws if the account can't open it
}
