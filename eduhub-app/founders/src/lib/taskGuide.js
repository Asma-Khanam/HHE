// The hand-holding guide (22/12/2026). A small card walks the consultant through the task with
// Back / Next. On an email task, Next opens the email already written from the database, which they
// check and Send — then the task ticks off by itself. `highlight` rings the real thing when it can
// be found (best effort, never blocks the flow). `go` opens a tab when the step is reached.

const ROW = '[data-tour-school="{school}"]';
const APPS = '[data-tour="ftab-applications"]';
const EMAILS = '[data-tour="ftab-emails"]';

export function guideFor(step) {
  const G = {
    enquiry: {
      title: "Send the availability email",
      steps: [
        { text: "This school hasn't been asked yet whether it has places.", highlight: ROW, go: { type: "visits" } },
        { text: "Press Next and I'll open the email, already written. You just check it and press Send.", opensEmail: true },
      ],
    },
    chase: {
      title: "Chase the school",
      steps: [
        { text: "We emailed this school but they haven't replied yet.", highlight: ROW, go: { type: "visits" } },
        { text: "Press Next to open a reminder email, ready to send.", opensEmail: true },
      ],
    },
    escalate: {
      title: "Call the school",
      steps: [
        { text: "This school still hasn't replied after 5 working days. Ring them if you can.", highlight: ROW, go: { type: "visits" } },
        { text: "Press Next to open one more email, ready to send.", opensEmail: true },
      ],
    },
    reply: {
      title: "See what the school said",
      steps: [
        { text: "This school has replied with places, tour times or an assessment date.", highlight: ROW, go: { type: "visits" } },
        { text: "Open the school's row to read what they said, then accept it or reply." },
      ],
    },
    offer: {
      title: "A tour time was offered",
      steps: [
        { text: "This school offered a tour time.", highlight: ROW, go: { type: "visits" } },
        { text: "Check it suits the family, then accept it or ask for another, in the school's row." },
      ],
    },
    share: {
      title: "Send the tour schedule",
      steps: [
        { text: "The tour at this school is confirmed.", highlight: ROW, go: { type: "visits" } },
        { text: "Send the parent the schedule from the school's row." },
      ],
    },
    feedback: {
      title: "Get the family's feedback",
      steps: [
        { text: "The family went to this tour.", highlight: ROW, go: { type: "visits" } },
        { text: "Ask them how it went, and save it in the school's row." },
      ],
    },
    tour_declined: {
      title: "Arrange another tour time",
      steps: [
        { text: "The family can't make this tour time.", highlight: ROW, go: { type: "visits" } },
        { text: "Ask the school for another time, then send the family the new schedule." },
      ],
    },
    offer_place: {
      title: "A place was offered",
      steps: [
        { text: "A place was offered. This is the Applications tab.", highlight: APPS, go: { type: "tab", tab: "applications" } },
        { text: "Open the application, then accept or decline the place with the family." },
      ],
    },
    assessment_dates: {
      title: "Set the assessment date",
      steps: [
        { text: "Assessment dates came in. This is the Applications tab.", highlight: APPS, go: { type: "tab", tab: "applications" } },
        { text: 'Open the application and press "Use this date" on the right one.' },
      ],
    },
    month_checkin: {
      title: "One month check-in",
      steps: [
        { text: "It's a month since the child started. This is the Emails tab.", highlight: EMAILS, go: { type: "emails" } },
        { text: "Send the family a short email to see how they're settling in, then tick this off." },
      ],
    },
  };
  return G[step] || null;
}
