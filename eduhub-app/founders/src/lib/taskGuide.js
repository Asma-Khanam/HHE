// The "what do I do here?" guide (22/12/2026). When a consultant clicks a task
// and lands on the family page, this says, in plain steps, what to do and where.
// Keyed by the task's step. Each guide: a short title, 2-4 numbered steps, and
// the label on the last button. Written for someone who has never seen the page.

const TAB_NAME = {
  visits: "School visits",
  applications: "Applications",
  emails: "Emails",
  accounting: "Accounting",
};

// school: the school's name (may be empty). tab: which tab the task opened.
export function guideFor(step, { school, tab } = {}) {
  const where = TAB_NAME[tab] || "this";
  const s = school || "the school";
  const G = {
    enquiry: {
      title: "Send the availability email",
      steps: [
        `You are on the ${where} tab, on ${s}'s row.`,
        `This school has not been asked yet whether it has places.`,
        `Open the row and press the button to send the availability email.`,
      ],
    },
    chase: {
      title: "Chase the school",
      steps: [
        `You are on the ${where} tab, on ${s}'s row.`,
        `We emailed ${s} but they have not replied yet.`,
        `Send them a reminder, or ring them, then tick this off.`,
      ],
    },
    escalate: {
      title: "Call the school",
      steps: [
        `You are on the ${where} tab, on ${s}'s row.`,
        `${s} has still not replied after 5 working days.`,
        `Ring the school. If they cannot help, ask the family if they want another school. Then tick this off.`,
      ],
    },
    reply: {
      title: "See what the school said",
      steps: [
        `You are on the ${where} tab, on ${s}'s row.`,
        `${s} has replied with places, tour times or an assessment date.`,
        `Open the row, read what they said, and accept it or reply.`,
      ],
    },
    offer: {
      title: "A tour time was offered",
      steps: [
        `You are on the ${where} tab, on ${s}'s row.`,
        `${s} has offered a tour time.`,
        `Check it suits the family, then accept it or ask for another time.`,
      ],
    },
    share: {
      title: "Send the tour schedule",
      steps: [
        `You are on the ${where} tab, on ${s}'s row.`,
        `The tour at ${s} is confirmed.`,
        `Send the schedule to the parent so they know when and where to go.`,
      ],
    },
    feedback: {
      title: "Get the family's feedback",
      steps: [
        `You are on the ${where} tab, on ${s}'s row.`,
        `The family has been to the tour at ${s}.`,
        `Ask them how it went and save what they said in the row.`,
      ],
    },
    tour_declined: {
      title: "Arrange another tour time",
      steps: [
        `You are on the ${where} tab, on ${s}'s row.`,
        `The family cannot make the tour time that was sent.`,
        `Ask ${s} for another time, then send the family the new schedule.`,
      ],
    },
    offer_place: {
      title: "A place was offered",
      steps: [
        `You are on the ${where} tab.`,
        `${s} has offered the child a place, and there is a date to reply by.`,
        `Check with the family, then accept or decline the place.`,
      ],
    },
    assessment_dates: {
      title: "Set the assessment date",
      steps: [
        `You are on the ${where} tab, on ${s}'s application.`,
        `${s} has sent assessment dates.`,
        `Press "Use this date" on the right one.`,
      ],
    },
    month_checkin: {
      title: "One month check-in",
      steps: [
        `It is one month since the child started school.`,
        `Send the family a short check-in email to see how they are settling in.`,
        `Then tick this off.`,
      ],
    },
  };
  return G[step] || null;
}
