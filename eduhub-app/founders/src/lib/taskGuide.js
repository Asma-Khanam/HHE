// The hand-holding guide (22/12/2026). When a consultant clicks a task and lands on the family
// page, this walks them through it with a small coach mark that points at the actual thing on
// the page and moves as they press Next. Each step: plain words, the element to ring (selector,
// {school} is filled in), and `go` — what to open before the step so the element is there.

const ROW = '[data-tour-school="{school}"]';
const SEND = ".ec-send";

export function guideFor(step) {
  const G = {
    enquiry: {
      title: "Send the availability email",
      steps: [
        { text: "This is the school. It hasn't been asked yet whether it has places.", selector: ROW, go: { type: "visits" } },
        { text: "The email is written for you — it gives the family's dates and asks for tour times. Check it, then press Send.", selector: SEND, go: { type: "enquiryDraft" } },
      ],
    },
    chase: {
      title: "Chase the school",
      steps: [
        { text: "This is the school. We emailed them but they haven't replied.", selector: ROW, go: { type: "visits" } },
        { text: "Send them a reminder here, or ring them. Check the email, then press Send.", selector: SEND, go: { type: "enquiryDraft" } },
        { text: "Once you've chased them, tick this off." },
      ],
    },
    escalate: {
      title: "Call the school",
      steps: [
        { text: "This is the school. It still hasn't replied after 5 working days.", selector: ROW, go: { type: "visits" } },
        { text: "Ring them. If they can't help, ask the family if they'd like another school. You can also send one more email — check it and press Send.", selector: SEND, go: { type: "enquiryDraft" } },
        { text: "Once you've chased them, tick this off." },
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
        { text: "A place was offered. This is the Applications tab.", selector: '[data-tour="ftab-applications"]', go: { type: "tab", tab: "applications" } },
        { text: "Check with the family, then accept or decline the place here." },
      ],
    },
    assessment_dates: {
      title: "Set the assessment date",
      steps: [
        { text: "The school sent assessment dates. This is the Applications tab.", selector: '[data-tour="ftab-applications"]', go: { type: "tab", tab: "applications" } },
        { text: 'Open the application and press "Use this date" on the right one.' },
      ],
    },
    month_checkin: {
      title: "One month check-in",
      steps: [
        { text: "It's one month since the child started. This is the Emails tab.", selector: '[data-tour="ftab-emails"]', go: { type: "emails" } },
        { text: "Send the family a short email to see how they're settling in, then tick this off." },
      ],
    },
  };
  return G[step] || null;
}
