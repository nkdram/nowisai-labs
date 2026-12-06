// A small labelled set for on-device intent routing.
// EXEMPLARS teach the nearest-neighbour router; EVAL is a separate set used only to score it.
export const EXEMPLARS = {
  refund_request: ["I was charged twice, please refund me", "I want my money back for this payment", "refund the duplicate charge"],
  cancel_plan: ["cancel my subscription", "I want to stop my plan and close the account", "please end my membership"],
  change_plan: ["upgrade me to the team plan", "switch my plan to monthly billing", "downgrade to the basic tier"],
  login_help: ["I can't log in to my account", "reset my password please", "the sign in code never arrives"],
  invoice_copy: ["send me a copy of my invoice", "I need a receipt for my company", "where can I download my bills"],
  general_question: ["what are your opening hours", "do you have an API", "which countries do you ship to"],
};

export const EVAL = [
  ["The same payment shows up two times on my statement, can I get one back?", "refund_request"],
  ["You billed my card again after I already paid, I want that reversed", "refund_request"],
  ["Please return the forty dollars you took by mistake", "refund_request"],
  ["I'm not happy with the product, give me a refund", "refund_request"],
  ["How do I shut down my account for good?", "cancel_plan"],
  ["Stop renewing my subscription next month", "cancel_plan"],
  ["I don't want the service anymore, close everything", "cancel_plan"],
  ["Terminate my contract at the end of the period", "cancel_plan"],
  ["Can I move from the annual plan to monthly?", "change_plan"],
  ["We hired five people, add seats to our plan", "change_plan"],
  ["Put me on the cheaper tier from now on", "change_plan"],
  ["I'd like the pro features, how do I upgrade?", "change_plan"],
  ["My password stopped working this morning", "login_help"],
  ["The two-factor text message is not coming through", "login_help"],
  ["It says my account is locked after three tries", "login_help"],
  ["I forgot which email I used to sign up and can't get in", "login_help"],
  ["My accountant needs the invoice for October", "invoice_copy"],
  ["Can you resend the receipt with our VAT number on it?", "invoice_copy"],
  ["Where are my past bills in the dashboard?", "invoice_copy"],
  ["I need a PDF of last year's payments for taxes", "invoice_copy"],
  ["Do you integrate with Slack?", "general_question"],
  ["Is there a student discount?", "general_question"],
  ["Where is your company based?", "general_question"],
  ["Does the app work offline?", "general_question"],
];
