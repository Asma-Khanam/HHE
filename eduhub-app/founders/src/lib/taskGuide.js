// The hand-holding guide (22/12/2026). It rings the real thing on the page and walks the
// consultant through with Back / Next, scrolling to the exact school row, then opening the
// email already written from the database. Each step: words, the element to ring (selector,
// {school} filled in), `go` (what to open when the step is reached), and `opensEmail` (the
// Next button opens the ready email box).

const ROW = '[data-tour-school="{school}"]';
const APPS = '[data-tour="ftab-applications"]';
const EMAILS = '[data-tour="ftab-emails"]';

export function guideFor(step) {
  const G = {
    enquiry: {
      title: "Send the availability email",
      steps: [
        { text: "This is the child and school you need to email. They haven't been asked yet whether there are places.", selector: ROW, go: { type: "visits" } },
        { text: "Press Next and I'll open the email, already written — you just check it and press Send.", selector: ROW, opensEmail: true },
      ],
    },
    chase: {
      title: "Chase the school",
      steps: [
        { text: "This is the school. We emailed them but they haven't replied yet.", selector: ROW, go: { type: "visits" } },
        { text: "Press Next to open a reminder email, ready to send. Or ring them.", selector: ROW, opensEmail: true },
      ],
    },
    escalate: {
      title: "Call the school",
      steps: [
        { text: "This school still hasn't replied after 5 working days. Ring them if you can.", selector: ROW, go: { type: "visits" } },
        { text: "Press Next to open one more email, ready to send.", selector: ROW, opensEmail: true },
      ],
    },
    reply: {
      title: "See what the school said",
      steps: [
        { text: "This is the school. They've replied.", selector: ROW, go: { type: "visits" } },
        { text: "Open this row to read what they said, then accept it or reply.", selector: ROW },
      ],
    },
    offer: {
      title: "A tour time was offered",
      steps: [
        { text: "This school offered a tour time.", selector: ROW, go: { type: "visits" } },
        { text: "Check it suits the family, then accept it or ask for another, in this row.", selector: ROW },
      ],
    },
    share: {
      title: "Send the tour schedule",
      steps: [
        { text: "The tour at this school is confirmed.", selector: ROW, go: { type: "visits" } },
        { text: "Send the parent the schedule from this row.", selector: ROW },
      ],
    },
    feedback: {
      title: "Get the family's feedback",
      steps: [
        { text: "The family went to this tour.", selector: ROW, go: { type: "visits" } },
        { text: "Ask them how it went, and save it in this row.", selector: ROW },
      ],
    },
    tour_declined: {
      title: "Arrange another tour time",
      steps: [
        { text: "The family can't make this tour time.", selector: ROW, go: { type: "visits" } },
        { text: "Ask the school for another time, then send the family the new schedule.", selector: ROW },
      ],
    },
    offer_place: {
      title: "A place was offered",
      steps: [
        { text: "A place was offered. This is the Applications tab.", selector: APPS, go: { type: "tab", tab: "applications" } },
        { text: "Open the application, then accept or decline the place with the family." },
      ],
    },
    assessment_dates: {
      title: "Set the assessment date",
      steps: [
        { text: "Assessment dates came in. This is the Applications tab.", selector: APPS, go: { type: "tab", tab: "applications" } },
        { text: 'Open the application and press "Use this date" on the right one.' },
      ],
    },
    month_checkin: {
      title: "One month check-in",
      steps: [
        { text: "It's a month since the child started. This is the Emails tab.", selector: EMAILS, go: { type: "emails" } },
        { text: "Send the family a short email to see how they're settling in, then tick this off." },
      ],
    },
  };
  return G[step] || null;
}
