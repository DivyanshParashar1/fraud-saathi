// Builds the two documents a victim needs, from the facts gathered so far.
// Drafts are in English because the national portal and bank grievance desks work in English.
// They are drafts only: there is no public API to file on the victim's behalf.
import { SCAM_TYPES } from './rules.js';

const VOLUNTARY = new Set(['investment_task', 'digital_arrest', 'lottery_prize', 'fake_job', 'sextortion', 'loan_app']);

const fmtINR = (n) => (typeof n === 'number' && isFinite(n) ? `Rs ${n.toLocaleString('en-IN')}` : '[amount]');
const blank = (v, label) => (v === undefined || v === null || v === '' ? `[${label}]` : String(v));

function incidentTime(facts, now = new Date()) {
  if (typeof facts.minutes_ago !== 'number') return '[date and time of transaction]';
  const t = new Date(now.getTime() - facts.minutes_ago * 60000);
  return `${t.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST (approx.)`;
}

export function buildDrafts({ facts = {}, scamType = 'general', summaryEn = '', now = new Date() }) {
  const type = SCAM_TYPES[scamType] || SCAM_TYPES.general;
  const when = incidentTime(facts, now);
  const story = summaryEn || '[Describe in your own words what happened, in order: who contacted you, what they said, what you did, and what money left your account.]';
  const complaint = [
    'DRAFT: COMPLAINT FOR NATIONAL CYBER CRIME REPORTING PORTAL (cybercrime.gov.in) / HELPLINE 1930',
    'Prepared with Fraud Saathi (unofficial helper). Check every field before you submit.',
    '',
    'Category: Online Financial Fraud',
    `Type of fraud: ${type}`,
    `Date and time of incident: ${when}`,
    `Platform / mode of contact: ${blank(facts.platform, 'phone call / WhatsApp / SMS / website')}`,
    '',
    'Suspect details',
    `- Phone number: ${blank(facts.suspect_phone, 'number that called or messaged you')}`,
    `- UPI ID / account / website / app: ${blank(facts.suspect_upi || facts.suspect_link_or_app, 'if known')}`,
    '',
    'Transaction details',
    `- Bank / wallet: ${blank(facts.bank_name, 'your bank or UPI app')}`,
    `- Payment mode: ${blank(facts.payment_method, 'UPI / card / net banking')}`,
    `- Transaction ID / UTR: ${blank(facts.transaction_id, '12-digit reference from the bank SMS')}`,
    `- Amount lost: ${fmtINR(facts.amount)}`,
    `- Date and time of transaction: ${when}`,
    '',
    'Description of incident',
    story,
    '',
    'Evidence I can upload: screenshots of call log / chats, bank SMS, bank statement entry.',
    `Complainant: ${blank(facts.victim_name, 'your full name')}, ${blank(facts.victim_city, 'your city and state')}, mobile [your number].`,
  ].join('\n');

  // Two different legal situations. If the victim did not authorise the debit (OTP/remote-access/SIM-swap style),
  // RBI's 2017 limited-liability circular is the right frame. If the victim made the transfer themselves after being
  // deceived (investment/task, digital arrest, lottery, job, sextortion), that circular generally does not apply:
  // the realistic ask is to flag and hold the receiving account via the 1930/CFCFRMS process.
  const voluntary = VOLUNTARY.has(scamType);
  const asks = voluntary ? [
    '1. Record this as a cyber-fraud complaint and raise it with the beneficiary bank so the receiving account can be flagged and the funds held, in coordination with the 1930 / National Cyber Crime Reporting Portal complaint.',
    '2. Share the beneficiary account / UPI details and transaction trail needed by the police and the cyber cell.',
    '3. Block my card / UPI / net banking if needed to prevent further loss.',
    '4. Give me a written acknowledgement with a complaint reference number.',
  ] : [
    '1. Immediately block my debit/credit card, UPI and net banking to stop further loss.',
    '2. Raise a dispute for the above transaction and coordinate with the beneficiary bank to hold the funds.',
    '3. Examine this as an unauthorised electronic banking transaction under RBI circular RBI/2017-18/15 dated 6 July 2017 ("Customer Protection – Limiting Liability of Customers in Unauthorised Electronic Banking Transactions") and apply the customer-liability and credit (shadow reversal) provisions of that circular as applicable.',
    '4. Give me a written acknowledgement with a complaint reference number.',
  ];
  const letter = [
    'To,',
    `The Branch Manager / Cyber Fraud Cell, ${blank(facts.bank_name, 'Name of your bank')}`,
    '[Branch address]',
    '',
    `Date: ${now.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'long' })}`,
    '',
    voluntary ? 'Subject: Report of cyber fraud and request to flag and hold funds in the beneficiary account' : 'Subject: Report of unauthorised / fraudulent transaction and request to block, investigate and reverse',
    '',
    'Dear Sir/Madam,',
    '',
    `I, ${blank(facts.victim_name, 'your full name')}, holder of account no. [your account number], am reporting a ${voluntary ? 'transfer made by me after being deceived by fraudsters' : 'fraudulent transaction'} of ${fmtINR(facts.amount)} made on ${when} through ${blank(facts.payment_method, 'UPI / card / net banking')}${facts.transaction_id ? ` (transaction reference ${facts.transaction_id})` : ' (transaction reference [UTR / reference no.])'}.`,
    '',
    `This happened because of a ${type.toLowerCase()}. ${summaryEn ? summaryEn : ''}`.trim(),
    '',
    'Date and time I received the bank alert / noticed the debit: [date, time]',
    `Date and time I am reporting to the bank: ${now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}`,
    '',
    'I request you to:',
    ...asks,
    '',
    `I have also reported this on the national cybercrime helpline 1930 / cybercrime.gov.in (acknowledgement no. [if available]).`,
    '',
    'Yours faithfully,',
    blank(facts.victim_name, 'Name'),
    'Mobile: [your number]',
  ].join('\n');

  return { complaint, bank_letter: letter };
}
