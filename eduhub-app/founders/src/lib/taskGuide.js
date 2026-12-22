// The "what do I do here?" guide (22/12/2026). When a consultant clicks a task and lands on
// the family page, this says, in plain steps, what to do — and each step with a `go` actually
// moves the page there (switches tab, opens the school's row, or opens the email already written).
// Keyed by the task's step. `go` is run by the family page; the school id is filled in there.

export function guideFor(step) {
  const G = {
    enquiry: {
      title: "Send the availability email",
      steps: [
        { text: "This takes you to the school's row on School visits.", go: { type: "visits" }, label: "Take me there" },
        { text: "This school has not been asked yet whether it has places." },
        { text: "The email is already written — it tells the school your family's dates and asks for tour times. I'll open it; just check it and press Send.", go: { type: "enquiryDraft" }, label: "Open the email ✉" },
      ],
    },
    chase: {
      title: "Chase the school",
      steps: [
        { text: "This takes you to the school's row on School visits.", go: { type: "visits" }, label: "Take me there" },
        { text: "We emailed this school but they have not replied yet. Send a reminder, or ring them.", go: { type: "enquiryDraft" }, label: "Open a reminder email ✉" },
        { text: "Once you have chased them, tick this off." },
      ],
    },
    escalate: {
      title: "Call the school",
      steps: [
        { text: "This takes you to the school's row on School visits.", go: { type: "visits" }, label: "Take me there" },
        { text: "This school has still not replied after 5 working days. Ring them. If they cannot help, ask the family if they want another school." },
        { text: "You can also send one more email from here. Then tick this off.", go: { type: "enquiryDraft" }, label: "Open an email ✉" },
      ],
    },
    reply: {
      title: "See what the school said",
      steps: [
        { text: "This opens the school's row on School visits.", go: { type: "visits" }, label: "Take me there" },
        { text: "The school replied with places, tour times or an assessment date." },
        { text: "Read what they said in the row, then accept it or reply." },
      ],
    },
    offer: {
      title: "A tour time was offered",
      steps: [
        { text: "This opens the school's row on School visits.", go: { type: "visits" }, label: "Take me there" },
        { text: "The school offered a tour time. Check it suits the family." },
        { text: "Accept it, or ask the school for another time, in the row." },
      ],
    },
    share: {
      title: "Send the tour schedule",
      steps: [
        { text: "This opens the school's row on School visits.", go: { type: "visits" }, label: "Take me there" },
        { text: "The tour is confirmed. The parent needs to know when and where to go." },
        { text: "Send them the schedule from the row." },
      ],
    },
    feedback: {
      title: "Get the family's feedback",
      steps: [
        { text: "This opens the school's row on School visits.", go: { type: "visits" }, label: "Take me there" },
        { text: "The family has been to this tour. Ask them how it went." },
        { text: "Save what they said in the row." },
      ],
    },
    tour_declined: {
      title: "Arrange another tour time",
      steps: [
        { text: "This opens the school's row on School visits.", go: { type: "visits" }, label: "Take me there" },
        { text: "The family cannot make the tour time that was sent." },
        { text: "Ask the school for another time, then send the family the new schedule." },
      ],
    },
    offer_place: {
      title: "A place was offered",
      steps: [
        { text: "This opens the Applications tab.", go: { type: "tab", tab: "applications" }, label: "Take me there" },
        { text: "The school has offered the child a place, and there is a date to reply by." },
        { text: "Check with the family, then accept or decline the place." },
      ],
    },
    assessment_dates: {
      title: "Set the assessment date",
      steps: [
        { text: "This opens the Applications tab.", go: { type: "tab", tab: "applications" }, label: "Take me there" },
        { text: "The school has sent assessment dates." },
        { text: 'Press "Use this date" on the right one.' },
      ],
    },
    month_checkin: {
      title: "One month check-in",
      steps: [
        { text: "It is one month since the child started school." },
        { text: "Send the family a short email to see how they are settling in.", go: { type: "emails" }, label: "Go to emails" },
        { text: "Then tick this off." },
      ],
    },
  };
  return G[step] || null;
}
