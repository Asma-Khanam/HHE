import { Link } from "react-router-dom";
import "./PrivacyPage.css";

// Public -- no login needed -- so it can be entered as the "account deletion"
// link in the Google Play Data safety form (Google requires a web page where
// a user can ask for their account to be deleted, as well as the in-app
// button). Apple's in-app button is Settings > Delete account.
//
// Once the founders choose the public support email, put it here. Until then
// the "can't sign in" line stays hidden rather than showing an address
// nobody has approved.
const SUPPORT_EMAIL = "";

export default function DeleteAccountPage() {
  return (
    <div className="privacy-shell">
      <main className="privacy-card">
        <Link to="/login" className="privacy-back">← Back</Link>
        <h1>Delete your account</h1>
        <p>
          You can delete your Heather Harries account and everything you entered or uploaded at any time.
          Deleting is permanent and can't be undone.
        </p>

        <h2>How to delete it</h2>
        <ul>
          <li>Open the app, or sign in on this website.</li>
          <li>Go to <strong>Settings</strong> and scroll to the bottom.</li>
          <li>Tap <strong>Delete my account</strong>, type DELETE to confirm, and tap <strong>Delete forever</strong>.</li>
        </ul>
        <p><Link to="/login" className="privacy-back">Sign in to delete your account →</Link></p>
        {SUPPORT_EMAIL && (
          <p>
            Can't sign in? Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from the address you
            registered with and we will delete the account for you.
          </p>
        )}

        <h2>What is deleted</h2>
        <ul>
          <li>Your login and email address</li>
          <li>Your details and your address</li>
          <li>Your children's details</li>
          <li>Every document and photo you uploaded</li>
        </ul>

        <h2>What we keep</h2>
        <ul>
          <li>
            Invoices and payment records. We are required to keep these for accounting. They are kept without a
            login, and nobody can sign in to the account again.
          </li>
        </ul>

        <p>
          Read the full <Link to="/privacy" className="privacy-back">privacy policy</Link>.
        </p>
      </main>
    </div>
  );
}
