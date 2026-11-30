# Enquiry replies and follow-ups

How website enquiries reach the studio, and the messages to send at each step. Edit the wording to your voice; keep the timings.

## How an enquiry arrives

1. A visitor answers the guided form on `/contact/` (what they want, where, stage, start, budget, notes, name and an optional phone number) and taps **Send on WhatsApp**.
2. WhatsApp opens with their answers filled in. At the same moment a **lead appears in Admin → CRM** with those answers already in the qualification fields, marked **Website · reply due**, with "Reply within 1 hour" due today. A copy also goes to Netlify Forms.
3. If they never press send in WhatsApp, the CRM lead is still there. If they left a number, call or message them; if not, the lead says "Watch WhatsApp for their message".
4. Log your first call or message on the lead. The badge clears, and the CRM shows your median **first reply** time for website enquiries over the last 30 days. Aim for under an hour in working hours.

## WhatsApp Business automatic messages

Set these once in the WhatsApp Business app: **Settings → Business tools**.

**Greeting message** (first message from a new contact):

> Hello, thank you for contacting Vanilla & Somethin'. We've received your message and one of our architects will reply shortly, usually within a few working hours (Monday to Saturday, 10 am to 7 pm IST). If you have site photos, drawings or a rough budget, feel free to send them here.

**Away message** (outside working hours):

> Thank you for your message. The studio is closed right now; we're back Monday to Saturday, 10 am to 7 pm IST, and will reply first thing. To book a free 30-minute clarity call in the meantime: https://cal.com/hisham-khalid-qyohid/30min

## First reply (within an hour)

> Hi {name}, thanks for getting in touch about your {project} in {location}. I'm {your name}, an architect at Vanilla & Somethin'. The best next step is a free 30-minute call to understand your plans, site and budget, and to tell you honestly how we can help. Would {day} at {time} or {day} at {time} suit you? It can be a phone or video call.

## Discovery call agenda (30 minutes, free)

1. **Their goal** (5 min): what they want and why now; who decides.
2. **Site and stage** (5 min): plot or property status, drawings, approvals, constraints.
3. **Budget reality** (5 min): their range against what it can realistically cover. Never quote a fee on the call.
4. **How we work** (10 min): stages, deliverables, what is and isn't included (no full-time supervision unless contracted), one relevant project.
5. **Next step** (5 min): agree what happens next and when.

Afterwards, the same day: record the outcome in the lead (Complimentary discovery call: Held, plus the agreed next step), and send a short recap:

> Thank you for your time today, {name}. As discussed: {two or three points}. Next step: {proposal by date / site visit / they will confirm}. Any questions in the meantime, just message here.

## Proposal follow-ups

Send the proposal from **Admin → Proposals** and mark it as sent. The CRM then sets each next follow-up for you when you log a contact: **day 2, 5, 10 and 21** after sending. After day 21 it asks you to close the lead as lost or move it to "Revisit later".

**Day 2** (check it arrived):
> Hi {name}, just checking the proposal reached you and opens properly. Happy to walk you through it on a short call.

**Day 5** (answer questions):
> Hi {name}, do you have any questions on the proposal, or would it help to look at one of the scope levels in more detail?

**Day 10** (help them decide):
> Hi {name}, if the timing or scope needs adjusting, we can tailor the proposal. What would make it easier to decide?

**Day 21** (close the loop):
> Hi {name}, I don't want to keep messaging if the timing isn't right. Shall I close this for now? We're always happy to pick it up again whenever you're ready.

No reply after day 21: mark the lead **Lost** (reason: No response) or **Revisit later** with a date.

## Automations (Admin → Automations)

The repetitive messages above, plus three more, are drafted for you from the studio's own data. **Nothing is sent automatically.** Each draft waits under **Ready to send**; read it, edit it if needed, then **Send on WhatsApp** (opens WhatsApp with the text filled in), **Send by email** (opens your mail app), or **Copy and mark sent**. A yellow count beside "Automations" in the sidebar shows how many are waiting.

| Automation | When it drafts | What it uses |
| --- | --- | --- |
| Lead Responder | A new website enquiry arrives | The visitor's answers, with a fit check (area, budget, start) |
| Proposal Follow-up | Day 2, 5, 10 and 21 after a proposal is marked sent | The messages above; only the latest step due, never a backlog |
| Weekly Client Update | Friday from 4 pm, through the weekend (or "Draft this week's updates now") | That week's site visits, finished tasks, milestones, decisions, next steps and open snags, per active project |
| Payment Collector | 1, 7 and 14 days after an invoice's due date | Invoice number, amount, due date, and the UPI and bank details from Settings |
| Review Requester | A project reaches Handover or Completed | The Google review link |

Each draft is created once (one reply per enquiry, one reminder per invoice per step, one update per project per week), so skipping a draft does not bring it back. Turn any automation off with its switch. Sending a lead reply or follow-up logs the contact on the lead, moves a new lead to Contacted and sets its next step, so the CRM's first-reply time stays accurate.

Fill in **Settings → Company** (UPI ID and bank details) so payment reminders say how to pay. Weekly updates only go out for projects with a client linked and something logged that week; attach site photos from the site log by hand.
