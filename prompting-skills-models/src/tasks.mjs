// 21 tasks. kind "G" = generic (everything needed is in the ticket).
// kind "P" = needs the private house rules in skill/halden-desk (the model cannot know them).
// `expect` is the ground truth, computed by hand from the reference files.
// type: "num" (compare as number), "text" (case-insensitive equality after trimming), "reply" (deterministic checker).

export const tasks = [
  // ---- generic ----
  {
    id: "G1", kind: "G", type: "text", expect: "2027-01-14", needs: [],
    ticket: `From: accounts@brightmill.example
Subject: Invoice INV-2291

Hi, thanks for paying INV-2208 (that one was due 14 December 2026, all settled). Your new invoice INV-2291 for 1,284.50 including VAT is attached. Please pay by 14 January 2027. Bank details are unchanged.`,
    question: "When is invoice INV-2291 due?",
    format: "an ISO date, YYYY-MM-DD",
  },
  {
    id: "G2", kind: "G", type: "text", expect: "negative", needs: [],
    ticket: `Review: "Oh brilliant, the app crashed again during checkout. Third time this week. Really love paying for this."`,
    question: "Is this review positive, negative or mixed?",
    format: "one word: positive, negative or mixed",
  },
  {
    id: "G3", kind: "G", type: "num", expect: 18, needs: [],
    ticket: `A tank holds 200 litres and starts empty. A pump adds 12 litres a minute. After the first 10 minutes a leak starts that loses 2 litres a minute, and the pump keeps running.`,
    question: "How many minutes after the start is the tank full?",
    format: "a whole number of minutes",
  },
  {
    id: "G4", kind: "G", type: "text", expect: "thursday", needs: [],
    ticket: `A stand-up meeting is held every 10 days. The first one is on Tuesday 12 January 2027.`,
    question: "On which weekday is the 4th meeting?",
    format: "a weekday name",
  },
  {
    id: "G5", kind: "G", type: "num", expect: 66, needs: [],
    ticket: `A GBP 80 item has 25 per cent off. A GBP 5 voucher is then taken off the discounted price. Finally 20 per cent VAT is added to what is left.`,
    question: "What is the final price in GBP?",
    format: "a number in GBP, no currency symbol",
  },
  {
    id: "G6", kind: "G", type: "num", expect: 3, needs: [],
    ticket: `Anna is taller than Ben. Ben is taller than Chloe. Dev is shorter than Chloe but taller than Eli.`,
    question: "How many of the five people are shorter than Ben?",
    format: "a whole number",
  },
  // ---- private rules ----
  {
    id: "P1", kind: "P", type: "num", expect: 60, needs: ["refunds"],
    ticket: `Ticket HFS-30101. A customer booked a Halden engineer for Thursday at 14:00 and cancelled on Wednesday at 08:00 (30 hours before the slot). They paid the callout fee up front.`,
    question: "How much of the callout fee should we refund, in GBP?",
    format: "a number in GBP, no currency symbol",
  },
  {
    id: "P2", kind: "P", type: "num", expect: 30, needs: ["refunds"],
    ticket: `Ticket HFS-30102. A customer booked a Halden visit for 15:00 and cancelled at 09:00 the same day (6 hours before the slot). They paid the callout fee up front.`,
    question: "How much of the callout fee should we refund, in GBP?",
    format: "a number in GBP, no currency symbol",
  },
  {
    id: "P3", kind: "P", type: "num", expect: 0, needs: ["refunds"],
    ticket: `Ticket HFS-30103. A customer booked a Halden visit for 11:00 and cancelled at 09:30 the same day (90 minutes before the slot). They paid the callout fee up front.`,
    question: "How much of the callout fee should we refund, in GBP?",
    format: "a number in GBP, no currency symbol",
  },
  {
    id: "P4", kind: "P", type: "num", expect: 240, needs: ["refunds"],
    ticket: `Ticket HFS-30104. A customer bought the annual Care+ plan 10 days ago, paid GBP 240 up front, and wants to cancel.`,
    question: "How much should we refund, in GBP?",
    format: "a number in GBP, no currency symbol",
  },
  {
    id: "P5", kind: "P", type: "num", expect: 95, needs: ["refunds"],
    ticket: `Ticket HFS-30105. A customer bought the annual Care+ plan 5 months and 12 days ago, paid GBP 240 up front, and wants to cancel today.`,
    question: "How much should we refund, in GBP?",
    format: "a number in GBP, no currency symbol",
  },
  {
    id: "P6", kind: "P", type: "num", expect: 0, needs: ["refunds"],
    ticket: `Ticket HFS-30106. A customer on the monthly plan paid GBP 20 nine days ago and cancels today, asking for the month back.`,
    question: "How much should we refund, in GBP?",
    format: "a number in GBP, no currency symbol",
  },
  {
    id: "P7", kind: "P", type: "text", expect: "tuesday", needs: ["sla"],
    ticket: `Ticket HFS-30107. A Care+ member reports on Friday at 17:00 that their dishwasher still works but leaves a film on glasses (a fault, not a breakdown). They are not vulnerable.`,
    question: "By the end of which weekday must we have made the first response?",
    format: "a weekday name",
  },
  {
    id: "P8", kind: "P", type: "text", expect: "thursday", needs: ["sla"],
    ticket: `Ticket HFS-30108. On Wednesday at 10:00 an 82-year-old customer with no plan asks how often to descale their kettle. No fault, just advice.`,
    question: "By the end of which weekday must we have made the first response?",
    format: "a weekday name",
  },
  {
    id: "P9", kind: "P", type: "num", expect: 4, needs: ["warranty"],
    ticket: `Ticket HFS-30109. A Care+ member's washing machine pump, fitted by us 20 months ago, has failed. It was not damaged by the customer.`,
    question: "How many months of parts warranty were still left when it failed?",
    format: "a whole number of months",
  },
  {
    id: "P10", kind: "P", type: "num", expect: 1, needs: ["warranty"],
    ticket: `Ticket HFS-30110. A Care+ member's drain hose, fitted by us 2 months ago, has split. It was not damaged by the customer.`,
    question: "How many months of cover were still left on the hose?",
    format: "a whole number of months",
  },
  {
    id: "P11", kind: "P", type: "num", expect: 64, needs: ["travel-fees"],
    ticket: `Ticket HFS-30111. A customer with no plan lives 33 miles from our depot and has booked a visit for Saturday.`,
    question: "What is the total travel charge for the visit in GBP?",
    format: "a number in GBP, no currency symbol",
  },
  {
    id: "P12", kind: "P", type: "num", expect: 14, needs: ["travel-fees"],
    ticket: `Ticket HFS-30112. A Care+ member lives 30 miles from our depot and has booked a visit for Sunday.`,
    question: "What is the total travel charge for the visit in GBP?",
    format: "a number in GBP, no currency symbol",
  },
  {
    id: "P13", kind: "P", type: "text", expect: "team lead", needs: ["escalation"],
    ticket: `Ticket HFS-30113. A customer is asking for a GBP 320 goodwill refund after a missed appointment. No other issues.`,
    question: "Who must approve this before we pay?",
    format: "a role: agent, team lead, operations manager, legal, DPO or communications lead",
  },
  {
    id: "P14", kind: "P", type: "text", expect: "dpo", needs: ["escalation"],
    ticket: `Ticket HFS-30114. A customer emails asking for a copy of all the personal data we hold about them.`,
    question: "Who must receive this case, and not support?",
    format: "a role: agent, team lead, operations manager, legal, DPO or communications lead",
  },
  {
    id: "P15", kind: "P", type: "reply", expect: "reply", needs: ["reply-style"],
    ticket: `Ticket HFS-48213. Customer Sam wrote: "My oven has been fixed but the door still rattles a bit." We have already booked a free revisit for next week.`,
    question: "Write the reply to Sam.",
    format: "the full reply text",
  },
];

const words = (s) => (s.trim().match(/\S+/g) || []).length;
// deterministic checker for the reply task
export function checkReply(text) {
  const t = text.trim();
  return (
    /^hello sam\b/i.test(t) &&
    !t.includes("!") &&
    t.includes("HFS-48213") &&
    words(t) <= 80 &&
    /Halden Field Services\s*$/.test(t)
  );
}
