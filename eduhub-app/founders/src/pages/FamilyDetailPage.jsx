import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams, useNavigate } from "react-router-dom";
import { getFamilyDetail, getCurrentStaff, shortId, friendlyError, touchFamilyActivity, getFamilyStages, listBlockedTimes, listFamilyActionRows, setTaskDone, updateShortlistTour } from "../lib/staffData";
import { computeFamilyActions } from "../lib/familyActions";
import { getMissingItems, getOutstandingDocuments, displayNameForChild } from "../lib/completeness";
import { householdAddress } from "../lib/address";
import CaseSettingsPanel from "../components/CaseSettingsPanel";
import ApplicationEmailPanel from "../components/ApplicationEmailPanel";
import PersonAvatar, { findProfilePhoto } from "../components/PersonAvatar";
import ApplicationsPanel from "../components/ApplicationsPanel";
import SchoolShortlistPanel from "../components/SchoolShortlistPanel";
import SchoolEnquiryDrafts from "../components/SchoolEnquiryDrafts";
import TasksPanel from "../components/TasksPanel";
import TaskGuide from "../components/TaskGuide";
import EmailComposer from "../components/EmailComposer";
import DocumentVaultPanel from "../components/DocumentVaultPanel";
import ActivityFeed from "../components/ActivityFeed";
import PaymentsPanel from "../components/PaymentsPanel";
import TabErrorBoundary from "../components/TabErrorBoundary";
import PlacementTimelinePanel from "../components/PlacementTimelinePanel";
import FamilyBalanceSummary from "../components/FamilyBalanceSummary";
import AccountingRecordsPanel from "../components/AccountingRecordsPanel";
import RecordFieldsEditor from "../components/RecordFieldsEditor";
import OverviewPanel from "../components/OverviewPanel";
import ArchiveFamilyControl from "../components/ArchiveFamilyControl";
import EmailsPanel from "../components/EmailsPanel";
import WhatsAppPanel from "../components/WhatsAppPanel";
import MeetingsPanel from "../components/MeetingsPanel";
import { AddressIcon, BudgetIcon, HouseholdIcon } from "../components/icons";
import {
  NATIONALITIES,
  LANGUAGES,
  RELIGIONS,
  ENGLISH_PROFICIENCY_LEVELS,
  GENDERS,
  BUDGET_STATUS_OPTIONS,
  FEE_RANGE_OPTIONS,
  HOUSING_BUDGET_OPTIONS,
  COST_GUIDANCE_OPTIONS,
  ACADEMIC_YEARS,
  CURRICULA,
  EDUCATION_GAPS_OPTIONS,
  REASONS_FOR_LEAVING,
  REPEATED_YEAR_OPTIONS,
  SCHOOL_REFUSAL_OPTIONS,
  SEN_DESCRIPTIVE_WORD_OPTIONS,
  SEN_DIAGNOSIS_OPTIONS,
  SEN_DISCLOSURE_OPTIONS,
  SEN_DOCUMENT_OPTIONS,
  SEN_INTERVENTION_FREQUENCY_OPTIONS,
  SEN_INTERVENTION_STATUS_OPTIONS,
  SEN_INTERVENTION_TYPE_OPTIONS,
  SEN_LSA_OPTIONS,
  SEN_OUTSIDE_PROFESSIONAL_OPTIONS,
  SEN_STATUS_OPTIONS,
  TERMS_WITH_FLEXIBLE,
  TRANSFER_CERTIFICATE_UNDERSTANDING,
  YEAR_GROUPS,
  YES_NO_OPTIONS,
} from "../data/formOptions";
import "./FamilyDetailPage.css";

// Age in whole years from a date of birth, for the "children" line in the
// header so a consultant on a phone sees ages without opening the family.
function ageInYears(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  if (now < new Date(now.getFullYear(), d.getMonth(), d.getDate())) age -= 1;
  return age >= 0 ? age : null;
}

// ---------------------------------------------------------------------------
// The full field list, in the same order and with the same wording the family
// sees on their own form (frontend/src/components/ApplicationForm.jsx). Kept
// as plain data rather than hand-written markup so a field added to the form
// later is a one-line addition here, and so nothing silently goes missing
// from the staff view just because nobody remembered to add a <div> for it.
//
// `wide: true` = a free-text/textarea field on the family's side, so it gets
// a full-width row here instead of sharing a line with another field.
// ---------------------------------------------------------------------------

const PARENT_FIELDS = [
  { key: "full_name", label: "Full name" },
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone" },
  { key: "nationality", label: "Nationality", type: "select", options: NATIONALITIES },
  // Was already collected on the family's own form (parents.religion has
  // existed in the schema from the start) but never shown or editable here.
  { key: "religion", label: "Religion", type: "select", options: RELIGIONS },
  { key: "first_language", label: "First language", type: "select", options: LANGUAGES },
  { key: "second_language", label: "Second language", type: "select", options: LANGUAGES },
  { key: "highest_qualification", label: "Highest qualification" },
  { key: "occupation_designation", label: "Job title" },
  { key: "employer_name", label: "Company" },
  { key: "move_type", label: "New position / international transfer" },
  { key: "address", label: "Their address", wide: true },
];

const CHILD_GENERAL_FIELDS = [
  { key: "first_name", label: "First name (as in passport)" },
  { key: "middle_name", label: "Middle name (as in passport)" },
  { key: "last_name", label: "Last name (as in passport)" },
  { key: "preferred_name", label: "Preferred name" },
  { key: "gender", label: "Gender", type: "select", strict: true, options: GENDERS },
  { key: "date_of_birth", label: "Date of birth", type: "date" },
  { key: "nationality", label: "Nationality", type: "select", options: NATIONALITIES },
  // CH-03 (September 2026 change request) — new field, no history before it.
  { key: "religion", label: "Religion", type: "select", options: RELIGIONS },
  // CH-04/CH-05: both became "select all that apply" on new array columns
  // (academic_years_of_entry / terms) rather than the old single-value
  // academic_year_of_entry / term — see schema addendum 25. `type:
  // "array_join"` reads the new column and renders it as a plain
  // comma-separated list, same idea as the "date"/"reference_status"
  // formatters just below.
  { key: "academic_years_of_entry", label: "Academic year(s) of entry", type: "multiselect", options: ACADEMIC_YEARS },
  { key: "current_year_group", type: "select", options: YEAR_GROUPS, label: "Current year group" },
  { key: "year_group_applying_for", type: "select", options: YEAR_GROUPS, label: "Year group applying for" },
  { key: "terms", label: "Term(s)", type: "multiselect", options: TERMS_WITH_FLEXIBLE },
  { key: "first_language", label: "First language", type: "select", options: LANGUAGES },
  { key: "second_language", label: "Second language", type: "select", options: LANGUAGES },
  { key: "english_first_home_language", type: "select", strict: true, options: YES_NO_OPTIONS, label: "English is first / home language?" },
  { key: "english_proficiency", label: "English proficiency", type: "select", options: ENGLISH_PROFICIENCY_LEVELS },
  { key: "address", label: "Where this child lives", wide: true },
  { key: "notes", label: "Notes", wide: true },
];

const CHILD_ADDITIONAL_FIELDS = [
  { key: "sports_hobbies_interests", label: "Sports, hobbies and interests", wide: true },
  { key: "sports_achievements", label: "Sports achievements", wide: true },
  { key: "gifted_talented", type: "select", strict: true, options: YES_NO_OPTIONS, label: "On the Gifted or Talented Register?" },
  { key: "medical_inclusion_needs", label: "Allergies or health conditions", wide: true },
  { key: "has_transfer_certificate", type: "select", strict: true, options: YES_NO_OPTIONS, label: "Has transfer / leaving certificate?" },
  { key: "transfer_certificate_understanding", label: "Understands the Transfer Certificate and attestation process?", type: "select", strict: true, options: TRANSFER_CERTIFICATE_UNDERSTANDING },
];

// SEN-01 (September 2026 change request) — "SEN and inclusion" became its
// own clearly headed section on the family's form rather than sitting
// inside additional information, so it gets its own subheading here too,
// replacing the old has_sen/sen_description pair above. `sen_diagnoses` is
// an array (multi-select on the form), same array_join formatter as
// academic_years_of_entry/terms above. The "Other" text and the concerns
// note only ever apply to their own answer, same showIf pattern as before.
const CHILD_SEN_FIELDS = [
  { key: "sen_status", type: "select", strict: true, options: SEN_STATUS_OPTIONS, label: "SEN and inclusion — status" },
  {
    key: "sen_concerns_description",
    label: "SEN and inclusion — concerns",
    wide: true,
    showIf: (c) => c?.sen_status === "No formal diagnosis, but we have concerns",
  },
  {
    key: "sen_diagnoses",
    label: "SEN and inclusion — diagnoses",
    type: "multiselect", options: SEN_DIAGNOSIS_OPTIONS,
    wide: true,
    showIf: (c) => c?.sen_status === "Yes, formally identified or diagnosed",
  },
  {
    key: "sen_diagnosis_other",
    label: "SEN and inclusion — other diagnosis",
    wide: true,
    showIf: (c) => c?.sen_status === "Yes, formally identified or diagnosed" && (c?.sen_diagnoses || []).includes("Other, please tell us"),
  },
  // SEN-02 — asked of every child regardless of the SEN-01 answer, so no
  // showIf here.
  { key: "sen_documents_held", label: "SEN and inclusion — documents held", type: "multiselect", options: SEN_DOCUMENT_OPTIONS, wide: true },
  // SEN-04 through SEN-11 (September 2026 change request).
  { key: "sen_intervention_status", type: "select", strict: true, options: SEN_INTERVENTION_STATUS_OPTIONS, label: "SEN and inclusion — intervention or support sessions" },
  {
    key: "sen_intervention_types",
    label: "SEN and inclusion — session types",
    type: "multiselect", options: SEN_INTERVENTION_TYPE_OPTIONS,
    wide: true,
    showIf: (c) => typeof c?.sen_intervention_status === "string" && c.sen_intervention_status.startsWith("Yes"),
  },
  {
    key: "sen_intervention_other",
    label: "SEN and inclusion — other session type",
    wide: true,
    showIf: (c) => (c?.sen_intervention_types || []).includes("Other"),
  },
  {
    key: "sen_intervention_frequency", type: "select", strict: true, options: SEN_INTERVENTION_FREQUENCY_OPTIONS,
    label: "SEN and inclusion — session frequency",
    showIf: (c) => (c?.sen_intervention_types || []).length > 0,
  },
  { key: "sen_lsa_status", type: "select", strict: true, options: SEN_LSA_OPTIONS, label: "SEN and inclusion — Learning Support Assistant / shadow teacher" },
  { key: "sen_descriptive_words", label: "SEN and inclusion — words used to describe child", type: "multiselect", options: SEN_DESCRIPTIVE_WORD_OPTIONS, wide: true },
  { key: "sen_outside_professionals", label: "SEN and inclusion — outside professionals", type: "multiselect", options: SEN_OUTSIDE_PROFESSIONAL_OPTIONS, wide: true },
  {
    key: "sen_outside_professionals_other",
    label: "SEN and inclusion — other outside professional",
    wide: true,
    showIf: (c) => (c?.sen_outside_professionals || []).includes("Other"),
  },
  { key: "sen_disclosure_preference", label: "SEN and inclusion — disclose support needs to schools?", type: "select", strict: true, wide: true, options: SEN_DISCLOSURE_OPTIONS },
  { key: "sen_additional_notes", label: "SEN and inclusion — anything else the family wants us to know", wide: true },
];

// SEN-10: "This answer must be clearly visible on the family record in the
// admin area. It governs what our team is allowed to share with a school."
// Deliberately its own constant, not folded into CHILD_SEN_FIELDS above —
// it's rendered as a badge on the child's card header (see PersonCard's
// `role` line below), not just another row in the field grid, so a
// consultant can't miss it before ever opening a school conversation.
const SEN_DISCLOSURE_LABELS = {
  "Yes, disclose everything upfront. I want a school that says yes with full knowledge": "Disclose everything upfront",
  "Yes, but let us discuss what and how first": "Disclose — discuss what/how first",
  "I would prefer to disclose after an offer is made": "Disclose after offer only",
  "I would rather not disclose. I would like to talk this through with you": "Prefers not to disclose — talk it through",
};

function senDisclosureBadgeLabel(child) {
  const v = (child?.sen_disclosure_preference || "").trim();
  return SEN_DISCLOSURE_LABELS[v] || null;
}

// DU-05 (September 2026 change request): "If 'No, please explain it' or
// 'Roughly' is chosen, flag it on the family record so our team knows to
// talk it through. This is where most relocating families come unstuck."
// Same card-header-badge treatment as SEN-10's disclosure preference above.
function needsTransferCertificateHelpBadge(child) {
  const v = child?.transfer_certificate_understanding;
  return v === "Roughly" || v === "No, please explain it" ? "Transfer Certificate — needs explaining" : null;
}

// A child's card can carry more than one badge at once (SEN-10's disclosure
// preference, DU-05's Transfer Certificate flag) — collects whichever apply.
// `warn: true` marks a flag as something that needs following up (amber),
// vs. a plain preference that's just informational (neutral) — so the two
// don't read as equally urgent at a glance.
function childCardFlags(child) {
  const flags = [];
  // Matches the SEN marker on the Overview child card: shown whenever the
  // family said the child has any identified need.
  const senStatus = (child?.sen_status || "").trim();
  if (senStatus !== "" && !senStatus.startsWith("No, none")) flags.push({ label: "SEN", warn: true });
  const disclosure = senDisclosureBadgeLabel(child);
  if (disclosure) flags.push({ label: disclosure, warn: false });
  const transferHelp = needsTransferCertificateHelpBadge(child);
  if (transferHelp) flags.push({ label: transferHelp, warn: true });
  return flags;
}

const SCHOOL_FIELDS = [
  { key: "school_name", label: "Current school" },
  { key: "year_group_of_leaving", type: "select", options: YEAR_GROUPS, label: "Year group of leaving" },
  // CS-01 (September 2026 change request): "Date last attended" removed —
  // it was never actually filled in from the family's side, so this just
  // stops showing a permanently-blank row.
  { key: "curriculum", type: "select", options: CURRICULA, label: "Curriculum" },
  { key: "contact_name", label: "Contact name at school" },
  { key: "contact_email", label: "Contact email at school" },
  { key: "contact_phone", label: "Contact phone at school" },
  { key: "reference_status", label: "Confidential reference", type: "reference_status" },
  { key: "reason_for_leaving", type: "select", options: REASONS_FOR_LEAVING, label: "Reason for leaving", wide: true },
  { key: "reason_for_leaving_details", label: "Reason for leaving — more detail", wide: true },
  // CS-04/CS-05/CS-06 (September 2026 change request).
  { key: "education_gaps_status", type: "select", strict: true, options: EDUCATION_GAPS_OPTIONS, label: "Gaps in education?" },
  {
    key: "education_gaps_details",
    label: "Gaps in education — detail",
    wide: true,
    showIf: (s) => s?.education_gaps_status === "Yes",
  },
  { key: "repeated_year_status", type: "select", strict: true, options: REPEATED_YEAR_OPTIONS, label: "Repeated a year, or asked to?" },
  {
    key: "repeated_year_details",
    label: "Repeated a year — detail",
    wide: true,
    showIf: (s) => !!s?.repeated_year_status && s.repeated_year_status !== "No",
  },
  { key: "school_refusal_status", type: "select", strict: true, options: SCHOOL_REFUSAL_OPTIONS, label: "Refused a place, or asked to leave?" },
  {
    key: "school_refusal_details",
    label: "Refused a place / asked to leave — detail",
    wide: true,
    showIf: (s) => s?.school_refusal_status === "Yes, refused a place" || s?.school_refusal_status === "Yes, asked to leave",
  },
];

function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function initial(name) {
  return (name || "?").trim().charAt(0).toUpperCase() || "?";
}

function isFilled(value) {
  return String(value ?? "").trim().length > 0;
}

// BUD-05 (September 2026 change request): "Any answer other than 'No thank
// you' should flag on the family record so our team follows it up." An
// empty answer (not asked yet) isn't a follow-up — only an actual "Yes
// please" or "Maybe later" is.
function wantsCostGuidanceFollowup(family) {
  const v = (family?.cost_guidance_response || "").trim();
  return v !== "" && v !== "No thank you";
}

// One label + value row. An unanswered field deliberately still renders (as a
// muted em dash) rather than being hidden — the whole point of this page is
// that the team can see what a family HASN'T given them yet, not just what
// they have.
function RecordField({ label, value, wide }) {
  const filled = isFilled(value);
  return (
    <div className={"rec-field" + (wide ? " rec-field-wide" : "")}>
      <span className="rec-field-label">{label}</span>
      <span className={"rec-field-value" + (filled ? "" : " is-empty")}>{filled ? value : "—"}</span>
    </div>
  );
}

// Addresses, 2026-09-02 onwards. There is no single family address any more:
// each parent and child has their own, because separated parents don't share
// one and a child may live with only one of them. families.home_address still
// exists and still mirrors the account holder's, so it stays the headline
// here — but the case a consultant actually needs to spot is the household
// that ISN'T all at one address, so anyone living elsewhere is called out by
// name rather than left to be noticed further down the record.
function AddressSummary({ family, parents, familyChildren, accountHolderRole }) {
  const main = householdAddress(family, parents);

  const elsewhere = [
    ...parents.map((p) => ({
      name: p.full_name || p.relationship,
      role: p.relationship,
      address: (p.address || "").trim(),
      isHolder: p.relationship === accountHolderRole,
    })),
    ...familyChildren.map((c, i) => ({
      name: displayNameForChild(c, i),
      role: "Child",
      address: (c.address || "").trim(),
      isHolder: false,
    })),
  ].filter((person) => !person.isHolder && person.address && person.address !== main);

  return (
    <section className="family-detail-card">
      <h2>
        <AddressIcon />
        Addresses
      </h2>
      <div className="rec-grid">
        <RecordField label="Household address" value={main} wide />
      </div>
      {elsewhere.length > 0 ? (
        <div className="address-split">
          <p className="address-split-head">
            {elsewhere.length} {elsewhere.length === 1 ? "person lives" : "people live"} at a different address
          </p>
          <ul>
            {elsewhere.map((person) => (
              <li key={`${person.role}-${person.name}`}>
                <strong>
                  {person.name} <span className="address-split-role">· {person.role}</span>
                </strong>
                <span>{person.address}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="family-detail-hint">Everyone on this application is at the same address.</p>
      )}
    </section>
  );
}

const BUDGET_FIELDS = [
  { key: "budget_status", label: "Set a budget for the move?", type: "select", strict: true, options: BUDGET_STATUS_OPTIONS, wide: true },
  { key: "comfortable_fee_range", label: "Comfortable fee range, per child", type: "select", strict: true, options: FEE_RANGE_OPTIONS },
  { key: "housing_budget", label: "Annual housing budget", type: "select", strict: true, options: HOUSING_BUDGET_OPTIONS },
  { key: "parent_work_location", label: "Parent work location" },
  { key: "preferred_living_area", label: "Where they're thinking of living", wide: true },
  { key: "cost_guidance_response", label: "Wants cost guidance?", type: "select", strict: true, options: COST_GUIDANCE_OPTIONS },
];

// Section 3, "Budget and relocation planning" (September 2026 change
// request) — AH-09/AH-10/AH-11 and BUD-01 through BUD-05 all live directly
// on the families row, same as home_address, so this card reads them the
// same way AddressSummary above reads home_address. BUD-05's flag is the
// one thing here that needs to be seen without opening this card — anything
// other than "No thank you" gets a visible amber badge right in the heading.
function BudgetSummary({ family, onSaved }) {
  const priorities = Array.isArray(family.school_priorities) ? family.school_priorities : [];
  const flagged = wantsCostGuidanceFollowup(family);

  return (
    <section className="family-detail-card">
      <h2>
        <BudgetIcon />
        Budget and relocation planning
        {flagged && <span className="family-detail-card-flag is-warn">Wants cost guidance — follow up</span>}
      </h2>
      <RecordFieldsEditor
        fields={BUDGET_FIELDS}
        source={family}
        table="families"
        recordId={family.id}
        familyId={family.id}
        currentStaffName=""
        onSaved={onSaved}
      />
      <div className="rec-grid">
        <div className="rec-field rec-field-wide">
          <span className="rec-field-label">Top school priorities, ranked</span>
          {priorities.length ? (
            <ol className="budget-priorities-list">
              {priorities.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
          ) : (
            <span className="rec-field-value is-empty">—</span>
          )}
        </div>
      </div>
    </section>
  );
}

// A person's profile block. Collapsible by default (defaultOpen — a founder
// landing on the page reads the record straight away); `flat` (September
// 2026 change request) drops the collapse/expand entirely for the
// Household section below, where a tab bar picks which one person is shown
// and it's always fully open.
function PersonCard({ name, role, docCount, photo, isChild = false, children, defaultOpen = true, flags, flat = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const isOpen = flat ? true : open;
  const headText = (
    <span className="person-card-head-text">
      <span className="person-card-name">
        {name}
        {/* SEN-10/DU-05: "must be clearly visible on the family record
            in the admin area" — right on the card header, not buried in
            the field grid below. A child can carry more than one. */}
        {(flags || []).map((f) => (
          <span key={f.label} className={"family-detail-card-flag" + (f.warn ? " is-warn" : "")}>
            {f.label}
          </span>
        ))}
      </span>
      <span className="person-card-role">
        {role}
        {docCount > 0 ? ` · ${docCount} document${docCount === 1 ? "" : "s"} on file` : " · no documents yet"}
      </span>
    </span>
  );
  return (
    <section className={"person-card" + (flat ? " person-card-flat" : "") + (isOpen ? "" : " is-collapsed")}>
      {/* flat: used for the Household section (September 2026 change
          request) — one member selected via a tab bar above, shown fully
          open with no collapse/expand of its own, so the header is a plain
          div rather than a toggle button. */}
      {flat ? (
        <div className="person-card-head person-card-head-static">
          <PersonAvatar doc={photo} name={name} fallback={role} isChild={isChild} className="person-card-avatar" />
          {headText}
        </div>
      ) : (
        <button type="button" className="person-card-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          <PersonAvatar doc={photo} name={name} fallback={role} isChild={isChild} className="person-card-avatar" />
          {headText}
          <span className="person-card-chevron">{open ? "▾" : "▸"}</span>
        </button>
      )}
      {isOpen && <div className="person-card-body">{children}</div>}
    </section>
  );
}

function countDocs(documentsByOwner, ownerType, id) {
  if (!id) return 0;
  return (documentsByOwner[`${ownerType}:${id}`] || []).filter((d) => d.document_type !== "profile_photo").length;
}

const FAMILY_DETAIL_TAB_KEYS = [
  "overview",
  "details",
  "visits",
  "applications",
  "timeline",
  "emails",
  "whatsapp",
  "meetings",
  "accounting",
  "documents",
  "history",
];

export default function FamilyDetailPage() {
  const { familyId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");
  const [currentStaffName, setCurrentStaffName] = useState("");
  // Supports deep-linking straight to a tab (e.g. from the school record's
  // "start application" handoff, which lands here on ?tab=applications)
  // instead of always opening on Family details.
  const [activeTab, setActiveTab] = useState(() => {
    // "invoices" is the tab's old name: keep old links and bookmarks working.
    const raw = searchParams.get("tab");
    const requested = raw === "invoices" ? "accounting" : raw;
    return FAMILY_DETAIL_TAB_KEYS.includes(requested) ? requested : "overview";
  });
  const [activeHouseholdKey, setActiveHouseholdKey] = useState(null);
  const [actionItems, setActionItems] = useState([]);
  // Red count on the School visits tab; looked at again whenever a tab changes, so it is up to date after working in it.
  useEffect(() => {
    let alive = true;
    listFamilyActionRows(familyId)
      .then(({ rows, suggestions, offers }) => alive && setActionItems(computeFamilyActions(rows, suggestions, offers)[familyId] || []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [familyId, activeTab]);
  // Which school to open when jumping between School visits and Applications.
  const [focusSchoolId, setFocusSchoolId] = useState(() => searchParams.get("school"));
  // School Visits workflow: the parent's unavailable times, and a counter the
  // tour slot review watches so it reloads when the shortlist below changes.
  const [blockedTimes, setBlockedTimes] = useState([]);
  const [reviewKey, setReviewKey] = useState(0);
  function goToApplications(schoolId) {
    setFocusSchoolId(schoolId || null);
    setActiveTab("applications");
  }
  function goToVisits(schoolId) {
    setFocusSchoolId(schoolId || null);
    setActiveTab("visits");
  }
  // An action that belongs to another tab (an unsent availability email is on
  // Emails, an offer to answer is on Applications) opens there instead.
  // `hl` says exactly what to light up on arrival: "doc:<id>" for a document row,
  // otherwise the id of an element on the page (a school visit row, an application).
  function goToTab(tab, schoolId, hl) {
    setFocusSchoolId(schoolId || null);
    setActiveTab(tab);
    setFlash({ target: hl || null, n: Date.now() });
  }
  const [flash, setFlash] = useState(() => ({ target: searchParams.get("hl"), n: 0 }));
  // The Tasks-page guide asks us to move the page: open a school's row, open the
  // availability email already written, or jump to a tab.
  const [visitsAutoDraft, setVisitsAutoDraft] = useState(null);
  const [guideEmail, setGuideEmail] = useState(null);
  async function handleGuideEmailSent() {
    const g = guideEmail;
    setGuideEmail(null);
    if (g?.rowId) {
      try {
        await updateShortlistTour(g.rowId, { enquiry_sent_at: new Date().toISOString(), enquiry_type: g.option, enquiry_skipped_at: null });
      } catch { /* the email still sent; it just could not be flagged */ }
    }
    const t = searchParams.get("task");
    if (t) {
      try { await setTaskDone(t, true); } catch { /* they can tick it on the Tasks page */ }
    }
    navigate("/staff/today");
  }
  function handleGuideAction(go) {
    if (!go) return;
    if (go.type === "enquiryDraft") {
      setFocusSchoolId(go.school || null);
      setActiveTab("visits");
      setVisitsAutoDraft({ schoolId: go.school, kind: "enquiry", n: Date.now() });
    } else if (go.type === "visits") {
      goToVisits(go.school || null);
    } else if (go.type === "emails") {
      setActiveTab("emails");
    } else if (go.type === "tab") {
      goToTab(go.tab, go.school, go.hl);
    }
  }
  // Scroll to the thing and glow for a few seconds, so nobody has to hunt for it.
  // The tab's data may still be loading, so look for it for up to three seconds.
  useEffect(() => {
    if (!flash.target || !detail) return undefined;
    const find = () =>
      flash.target.startsWith("doc:")
        ? document.querySelector(`[data-flash-doc~="${flash.target.slice(4)}"]`)
        : document.getElementById(flash.target);
    let tries = 0;
    let off = null;
    const timer = setInterval(() => {
      const el = find();
      if (!el && ++tries <= 20) return;
      clearInterval(timer);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.remove("hh-flash");
      void el.offsetWidth; // restart the animation if it is already glowing
      el.classList.add("hh-flash");
      off = setTimeout(() => el.classList.remove("hh-flash"), 4500);
    }, 150);
    return () => {
      clearInterval(timer);
      if (off) clearTimeout(off);
    };
  }, [flash, detail, activeTab]);
  const [whatsNeededOpen, setWhatsNeededOpen] = useState(false);

  // Shared by the initial load and by DocumentVaultPanel (addendum 35) —
  // a document upload/replace/remove is simplest to just refetch after,
  // rather than hand-patching every possible shape that change could take
  // (a brand-new row, an old one gone, a multi-file slot growing by one).
  function refreshFamily() {
    return getFamilyDetail(familyId)
      .then(setDetail)
      .catch((err) => setError(friendlyError(err, "Couldn't load this family.")));
  }

  // Passed to DocumentVaultPanel as onChanged and CaseSettingsPanel /
  // ApplicationEmailPanel as onFamilyChange — every one of those is staff
  // editing this family, so it counts the same as a RecordFieldsEditor save.
  function refreshFamilyAndTouch() {
    touchFamilyActivity(familyId);
    return refreshFamily();
  }
  // Addendum 80: the database moves the stage as tours, applications and
  // placements change -- re-read it straight after, so the Case bar above
  // the tabs is never behind what's just happened.
  function refreshStages() {
    getFamilyStages(familyId)
      .then((row) => row && setDetail((d) => (d ? { ...d, family: { ...d.family, ...row } } : d)))
      .catch(() => {});
  }
  function handleFamilyFieldChange(updated) {
    setDetail((d) => ({ ...d, family: { ...d.family, ...updated } }));
    touchFamilyActivity(familyId);
  }

  useEffect(() => {
    setDetail(null);
    setError("");
    refreshFamily();
    // Addendum 37 — opening a family's record is itself the "she opens a
    // caseload" half of "that should go up [the Caseload list]."
    touchFamilyActivity(familyId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [familyId]);

  // The parent's unavailable times (School Visits workflow, addendum 142).
  // Not having run that addendum yet must not break the page.
  useEffect(() => {
    setBlockedTimes([]);
    listBlockedTimes(familyId)
      .then(setBlockedTimes)
      .catch(() => {});
  }, [familyId]);

  useEffect(() => {
    getCurrentStaff()
      .then((staff) => setCurrentStaffName(staff?.full_name || staff?.email || ""))
      .catch(() => {});
  }, []);

  // Addendum 33 (September 2026 change request) — RecordFieldsEditor saves
  // straight to Supabase itself; these just fold the saved row back into
  // this page's own state afterwards.
  function handleParentSaved(updated) {
    setDetail((d) => ({ ...d, parents: d.parents.map((p) => (p.id === updated.id ? updated : p)) }));
    touchFamilyActivity(familyId);
  }
  function handleChildSaved(updated) {
    setDetail((d) => ({ ...d, children: d.children.map((c) => (c.id === updated.id ? updated : c)) }));
    touchFamilyActivity(familyId);
  }
  // The Applications tab edits its own copy of the applications (so typing
  // stays snappy) and reports every change back here. Without this, going to
  // another tab and coming back re-opened the panel from the copy loaded when
  // the page first opened, so recent stage changes and reasons looked lost.
  function handleApplicationsChange(nextByChild) {
    setDetail((d) => (d ? { ...d, applicationsByChild: nextByChild } : d));
  }
  function handleSchoolSaved(updated) {
    setDetail((d) => {
      const idx = d.children.findIndex((c) => c.id === updated.child_id);
      if (idx === -1) return d;
      const currentSchools = [...d.currentSchools];
      currentSchools[idx] = updated;
      return { ...d, currentSchools };
    });
    touchFamilyActivity(familyId);
  }

  if (error) {
    return (
      <div className="family-detail-page">
        <Link to="/staff/families" className="hh-link-btn">
          ‹ Back to caseload
        </Link>
        <div className="hh-form-banner hh-form-banner-error" style={{ marginTop: 16 }}>
          {error}
        </div>
      </div>
    );
  }

  if (!detail) return <div className="family-detail-page">Loading…</div>;

  const {
    family,
    parents,
    parentsOrdered,
    accountHolderRole,
    children,
    currentSchools,
    documentsByOwner,
    applicationsByChild,
    tasks,
    caseNotes,
    payments,
    staff,
    schoolCatalog,
    ownerName,
    displayName,
  } = detail;

  // No homeAddress here on purpose. The single family-wide address was
  // retired on 2026-09-02 — every parent and child has their own now, and
  // families.home_address is just kept in step with the account holder's.
  // Passing it would have this panel chase a field the family can no longer
  // see, which is exactly what it was doing until this was synced.
  const completenessArgs = {
    parents: parentsOrdered,
    accountHolderRole,
    children,
    currentSchools,
    documentsByOwner,
    // AH-09/AH-10/BUD-01 (September 2026 change request) — family-level
    // answers, synced here from frontend/src/lib/completeness.js so this
    // page's readiness % and missing-item count agree with what the family
    // themselves sees, rather than treating these as permanently missing.
    schoolPriorities: family.school_priorities,
    comfortableFeeRange: family.comfortable_fee_range,
    budgetStatus: family.budget_status,
  };
  // Documents stopped blocking the family's Submit button on 2026-09-02, so
  // getMissingItems() is required fields only now. Staff still need the full
  // picture of what's outstanding, so the two lists are joined back together
  // here — fields first (those are what hold up the application), then the
  // documents we're still waiting on.
  const missingFields = getMissingItems(completenessArgs);
  const outstandingDocs = getOutstandingDocuments(completenessArgs);
  const missing = [...missingFields, ...outstandingDocs];

  // Only parents who actually exist as a row get a record card — a family
  // that only ever filled in one side shouldn't get a ghost "Father" card
  // full of dashes. Ordered Mother first, then Father, same as the form.
  const namedParents = ["Mother", "Father"]
    .map((role) => (parents || []).find((p) => p.relationship === role))
    .filter(Boolean);

  // Household section (September 2026 change request) — one member picked
  // via a tab bar, matching the page's own tabs above, rather than showing
  // everyone in a list or a grid at once.
  const householdMembers = [
    ...(parents || [])
      .filter((p) => p.full_name)
      .map((p) => ({ key: `parent-${p.id}`, type: "parent", name: p.full_name, data: p })),
    ...children.map((c, i) => ({
      key: `child-${c.id}`,
      type: "child",
      name: displayNameForChild(c, i),
      data: c,
      currentSchool: currentSchools[i] || null,
    })),
  ];
  const activeHouseholdMember =
    householdMembers.find((m) => m.key === activeHouseholdKey) || householdMembers[0] || null;

  // What the School visits workflow emails need to open the composer: who is
  // sending, the family's reply address, and a line per child.
  const visitComposerCtx = {
    staffName: currentStaffName,
    familyAddress: (() => {
      const alias = (parents || []).find((p) => p.application_alias)?.application_alias || family.application_alias;
      return alias ? `${alias}@applications.heatherharries.com` : "";
    })(),
    childLines: children.map((c, i) => {
      const name = c.preferred_name || c.first_name || (c.full_name || "").split(" ")[0] || `Child ${i + 1}`;
      const year = c.year_group_applying_for?.split(" /")[0];
      return [name, year].filter(Boolean).join(", ");
    }),
  };

  return (
    <div className="family-detail-page">
      <div className="family-detail-topbar">
        <Link to="/staff/families" className="hh-link-btn">
          ‹ Back to caseload
        </Link>
        <ArchiveFamilyControl family={family} onChanged={refreshFamily} />
      </div>

      <div className="family-detail-header">
        <PersonAvatar
          doc={findProfilePhoto(documentsByOwner[`parent:${(namedParents[0] || (parents || [])[0])?.id}`])}
          name={null}
          fallback={initial(displayName)}
          className="family-detail-avatar"
        />
        <div className="family-detail-header-text">
          <h1>{displayName}</h1>
          <div className="family-detail-meta">
            <code>{shortId(family.id)}</code>
            <span>
              {children.length} {children.length === 1 ? "child" : "children"}
            </span>
            <span>owner {ownerName}</span>
            <span>on file since {formatDate(family.created_at)}</span>
            {/* Sept 2026: Submit's only real job used to be picking the
                family's default landing page, which is now always the
                Dashboard -- this is what makes submitting still mean
                something, a visible "this family says they're done for
                now" signal for staff rather than an invisible flag. */}
            <span className={"family-detail-intake-badge" + (family.intake_status === "submitted" ? " is-submitted" : "")}>
              {family.intake_status === "submitted"
                ? `Submitted${family.intake_submitted_at ? " " + formatDate(family.intake_submitted_at) : ""}`
                : "Still filling in"}
            </span>
            {wantsCostGuidanceFollowup(family) && (
              <span className="family-detail-card-flag is-warn">Wants cost guidance — follow up</span>
            )}
          </div>
          {children.length > 0 && (
            <div className="family-detail-kids">
              {children.map((c, i) => {
                const age = ageInYears(c.date_of_birth);
                const name = c.preferred_name || c.first_name || (c.full_name || "").split(" ")[0] || `Child ${i + 1}`;
                return (
                  <span key={c.id} className="family-detail-kid">
                    {name}
                    {age !== null && <b>{age}</b>}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <CaseSettingsPanel
        family={family}
        staff={staff}
        childIds={children.map((c) => c.id)}
        onFamilyChange={handleFamilyFieldChange}
        heldPlaces={children.flatMap((c) =>
          (applicationsByChild?.[c.id] || [])
            .filter((a) => a.status === "offer_accepted" && a.placement_hold)
            .map((a) => `${c.preferred_name || c.first_name || "Child"} at ${a.schoolName || "a school"}`)
        )}
        entryLine={(() => {
          const uniq = (key) => [...new Set(children.flatMap((c) => (Array.isArray(c[key]) ? c[key] : [])).filter(Boolean))];
          return [uniq("academic_years_of_entry").sort().join(", "), uniq("terms").join(", ")].filter(Boolean).join(" · ");
        })()}
      />

      <div className="family-detail-tabs" role="tablist">
        {[
          ["overview", "Overview"],
          ["details", "Family details"],
          ["visits", "School visits"],
          ["applications", "Applications"],
          ["timeline", "Placement timeline"],
          ["emails", "Emails"],
          ["whatsapp", "WhatsApp"],
          ["meetings", "Meetings"],
          ["accounting", "Accounting"],
          ["documents", "Documents"],
          ["history", "History"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            className={"family-detail-tab" + (activeTab === key ? " is-active" : "")}
            data-tour={"ftab-" + key}
            onClick={() => setActiveTab(key)}
          >
            {label}
            {key === "visits" && actionItems.length > 0 && (
              <span className="family-detail-tab-flag" title={actionItems.map((a) => a.label).join("\n")}>
                {actionItems.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {activeTab === "overview" && (
        <OverviewPanel
          family={family}
          displayName={displayName}
          namedParents={namedParents}
          familyChildren={children}
          applicationsByChild={applicationsByChild}
          onFamilyRefresh={refreshFamily}
          tasks={tasks}
          onGoToVisits={goToVisits}
          onGoToTab={goToTab}
          onGoToApplications={() => setActiveTab("applications")}
          onGoToMember={(key) => {
            setActiveHouseholdKey(key);
            setActiveTab("details");
            // Jump to the Household card (further down the tab) so the
            // chosen person's card is what's on screen.
            setTimeout(() => {
              document.getElementById("household-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 80);
          }}
          onProgressChange={refreshStages}
          caseNotes={caseNotes}
          staff={staff}
          currentSchools={currentSchools}
          schoolCatalog={schoolCatalog}
        />
      )}

      {activeTab === "details" && (
        <div className="family-detail-tab-stack">
      <div className="family-detail-grid">
        <div className="family-detail-col">
          <AddressSummary
            family={family}
            parents={namedParents}
            familyChildren={children}
            accountHolderRole={accountHolderRole}
          />

          <BudgetSummary family={family} onSaved={handleFamilyFieldChange} />
        </div>

        <div className="family-detail-col">
          <TasksPanel familyId={family.id} tasks={tasks} staff={staff} />

          <section className={"family-detail-card" + (whatsNeededOpen ? "" : " is-collapsed-card")}>
            <button
              type="button"
              className="family-detail-card-toggle"
              onClick={() => setWhatsNeededOpen((v) => !v)}
              aria-expanded={whatsNeededOpen}
            >
              <h2>
                What&apos;s needed
                {missing.length > 0 && <span className="family-detail-card-count">{missing.length}</span>}
              </h2>
              <span className="person-card-chevron">{whatsNeededOpen ? "▾" : "▸"}</span>
            </button>
            {whatsNeededOpen &&
              (missing.length === 0 ? (
                <p className="family-detail-hint">Everything required is on file.</p>
              ) : (
                <>
                  <ul className="missing-list">
                    {missing.map((item, i) => (
                      <li key={i} className="missing-row">
                        <span className={"missing-dot" + (item.kind === "document" ? " is-document" : "")} />
                        {item.label}
                      </li>
                    ))}
                  </ul>
                  <p className="family-detail-hint">
                    {missingFields.length
                      ? `${missingFields.length} required field${missingFields.length === 1 ? "" : "s"} still hold${
                          missingFields.length === 1 ? "s" : ""
                        } up submitting. `
                      : "Nothing is holding up submitting. "}
                    {outstandingDocs.length
                      ? `${outstandingDocs.length} document${
                          outstandingDocs.length === 1 ? "" : "s"
                        } still to come — those never block the family from submitting.`
                      : "All documents are in."}
                  </p>
                </>
              ))}
          </section>
        </div>
      </div>

        <section className="family-detail-card" id="household-section">
          <h2>
            <HouseholdIcon />
            Household
          </h2>
          {/* September 2026 change request: this used to list every member
              at once (a masonry grid before that, a flat collapsible list
              before that) — the founders wanted it to work like the page's
              own tabs above instead: pick a person, see their whole profile
              open at full width, nothing else in the way. */}
          {householdMembers.length === 0 ? (
            <p className="household-empty-hint">Nothing filled in yet.</p>
          ) : (
            <>
              <div className="family-detail-tabs household-tabs" role="tablist">
                {householdMembers.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    role="tab"
                    aria-selected={activeHouseholdMember.key === m.key}
                    className={"family-detail-tab" + (activeHouseholdMember.key === m.key ? " is-active" : "")}
                    onClick={() => setActiveHouseholdKey(m.key)}
                  >
                    {m.name}
                  </button>
                ))}
              </div>

              {activeHouseholdMember.type === "parent" && (
                <PersonCard
                  key={activeHouseholdMember.key}
                  flat
                  name={activeHouseholdMember.data.full_name}
                  role={
                    activeHouseholdMember.data.relationship +
                    (activeHouseholdMember.data.relationship === accountHolderRole ? " · Account holder" : "") +
                    (activeHouseholdMember.data.phone ? ` · ${activeHouseholdMember.data.phone}` : "") +
                    (activeHouseholdMember.data.email ? ` · ${activeHouseholdMember.data.email}` : "")
                  }
                  docCount={countDocs(documentsByOwner, "parent", activeHouseholdMember.data.id)}
                  photo={findProfilePhoto(documentsByOwner[`parent:${activeHouseholdMember.data.id}`])}
                >
                  <RecordFieldsEditor
                    title="Parent details"
                    fields={PARENT_FIELDS}
                    source={activeHouseholdMember.data}
                    table="parents"
                    recordId={activeHouseholdMember.data.id}
                    familyId={family.id}
                    currentStaffName={currentStaffName}
                    onSaved={handleParentSaved}
                  />
                </PersonCard>
              )}

              {activeHouseholdMember.type === "child" && (
                <PersonCard
                  key={activeHouseholdMember.key}
                  flat
                  isChild
                  name={activeHouseholdMember.name}
                  role={
                    (activeHouseholdMember.data.date_of_birth
                      ? `DOB ${formatDate(activeHouseholdMember.data.date_of_birth)}`
                      : "DOB not on file") +
                    (activeHouseholdMember.data.current_year_group
                      ? ` · now ${activeHouseholdMember.data.current_year_group}`
                      : "") +
                    (activeHouseholdMember.data.year_group_applying_for
                      ? ` · applying for ${activeHouseholdMember.data.year_group_applying_for}`
                      : "")
                  }
                  docCount={countDocs(documentsByOwner, "child", activeHouseholdMember.data.id)}
                  photo={findProfilePhoto(documentsByOwner[`child:${activeHouseholdMember.data.id}`])}
                  flags={childCardFlags(activeHouseholdMember.data)}
                >
                  {/* Household address, read-only here — it's the family's
                      own field (families.home_address), edited from the
                      Household address card in Family details, not
                      per-child. Shown on every child's card too so staff
                      don't have to leave the child's profile to see it. */}
                  <div className="rec-grid">
                    <RecordField label="Family address" value={householdAddress(family, namedParents)} wide />
                  </div>

                  <RecordFieldsEditor
                    title="General info"
                    fields={CHILD_GENERAL_FIELDS}
                    source={activeHouseholdMember.data}
                    table="children"
                    recordId={activeHouseholdMember.data.id}
                    familyId={family.id}
                    currentStaffName={currentStaffName}
                    onSaved={handleChildSaved}
                  />

                  <RecordFieldsEditor
                    title="Additional info"
                    fields={CHILD_ADDITIONAL_FIELDS}
                    source={activeHouseholdMember.data}
                    table="children"
                    recordId={activeHouseholdMember.data.id}
                    familyId={family.id}
                    currentStaffName={currentStaffName}
                    onSaved={handleChildSaved}
                  />

                  <RecordFieldsEditor
                    title="SEN and inclusion"
                    fields={CHILD_SEN_FIELDS}
                    source={activeHouseholdMember.data}
                    table="children"
                    recordId={activeHouseholdMember.data.id}
                    familyId={family.id}
                    currentStaffName={currentStaffName}
                    onSaved={handleChildSaved}
                  />

                  <h3 className="rec-subhead">Current school</h3>
                  {/* NAV-02 (September 2026 change request): the family's form
                      copies a sibling's school once rather than linking to it
                      live, so this reads whichever sibling was chosen at copy
                      time and shows their CURRENT name — same as the family's
                      own view — while the copied fields below stay frozen at
                      whatever they were when copied. */}
                  {(() => {
                    const siblingId = activeHouseholdMember.currentSchool?.same_as_sibling_child_id;
                    if (!siblingId) return null;
                    const siblingIdx = children.findIndex((sib) => sib.id === siblingId);
                    if (siblingIdx === -1) return null;
                    return (
                      <p className="family-detail-hint">
                        Same school as {displayNameForChild(children[siblingIdx], siblingIdx)} (copied once, not linked —
                        editing one doesn't change the other).
                      </p>
                    );
                  })()}
                  <RecordFieldsEditor
                    fields={SCHOOL_FIELDS}
                    source={activeHouseholdMember.currentSchool || {}}
                    table="current_schools"
                    recordId={activeHouseholdMember.currentSchool?.id}
                    insertExtra={{ child_id: activeHouseholdMember.data.id }}
                    familyId={family.id}
                    currentStaffName={currentStaffName}
                    onSaved={handleSchoolSaved}
                  />
                </PersonCard>
              )}
            </>
          )}
        </section>
        </div>
      )}

      {activeTab === "visits" && (
        <div className="family-detail-stack">
          <SchoolShortlistPanel
            currentSchools={currentSchools}
            familyId={family.id}
            familyChildren={children}
            applicationsByChild={applicationsByChild}
            onFamilyRefresh={refreshFamily}
            onGoToApplications={goToApplications}
            onProgressChange={() => {
              refreshStages();
              setReviewKey((k) => k + 1);
            }}
            focusSchoolId={focusSchoolId}
            autoDraft={visitsAutoDraft}
            onGuideEmail={setGuideEmail}
            visit={{
              family,
              familyName: displayName,
              parents: parents || [],
              composerCtx: visitComposerCtx,
              blocked: blockedTimes,
              onBlockedChange: async () => setBlockedTimes(await listBlockedTimes(family.id)),
              onFamilyChanged: refreshFamily,
            }}
          />
        </div>
      )}

      {activeTab === "applications" && (
        <div className="family-detail-stack">
          <ApplicationsPanel
            familyId={family.id}
            familyName={displayName}
            familyChildren={children}
            applicationsByChild={applicationsByChild}
            onApplicationsChange={handleApplicationsChange}
            schoolCatalog={schoolCatalog}
            parents={parents || []}
            highlightSchoolId={focusSchoolId}
            onProgressChange={refreshStages}
            onGoToVisits={goToVisits}
            staff={staff}
          />

          <div id="application-email-section" />
          <ApplicationEmailPanel
            family={family}
            familyDisplayNameValue={displayName}
            onFamilyChange={handleFamilyFieldChange}
            parents={namedParents}
            onParentChange={handleParentSaved}
          />
        </div>
      )}

      {activeTab === "timeline" && (
        <div className="family-detail-stack">
          <PlacementTimelinePanel
            familyId={family.id}
            familyChildren={children}
            applicationsByChild={applicationsByChild}
            schoolCatalog={schoolCatalog}
          />
        </div>
      )}

      {activeTab === "whatsapp" && (
        <TabErrorBoundary>
          <WhatsAppPanel familyId={family.id} />
        </TabErrorBoundary>
      )}

      {activeTab === "emails" && (
        <TabErrorBoundary>
        <SchoolEnquiryDrafts
          focusSchoolId={focusSchoolId}
          familyId={family.id}
          family={family}
          familyName={displayName}
          familyChildren={children}
          blocked={blockedTimes}
          composerCtx={visitComposerCtx}
          refreshKey={reviewKey}
          onChanged={() => setReviewKey((k) => k + 1)}
        />
        <EmailsPanel
          familyId={family.id}
          notes={caseNotes}
          familyName={displayName}
          familyChildren={children}
          moveDate={family.planned_move_date || ""}
          dubaiFrom={family.dubai_available_from || ""}
          dubaiUntil={family.dubai_available_until || ""}
          entryPhrase={(() => {
            // Miss Lyndsay, 12 Oct 2026: schools should hear the start term the
            // family chose, not the dates they are visiting Dubai.
            const uniq = (key) => [...new Set(children.flatMap((c) => (Array.isArray(c[key]) ? c[key] : [])).filter(Boolean))];
            const terms = uniq("terms").filter((x) => !/flexible/i.test(x));
            const years = uniq("academic_years_of_entry").sort();
            if (terms.length) return `for ${terms.join(" or ")}${years.length ? `, ${years.join(" or ")}` : ""}`;
            if (years.length) return `for the ${years.join(" or ")} academic year`;
            return "";
          })()}
          familyAddress={(() => {
            const alias = (parents || []).find((p) => p.application_alias)?.application_alias || family.application_alias;
            return alias ? `${alias}@applications.heatherharries.com` : "";
          })()}
          documents={[
            ...(parents || []).map((p) => ({ owner: `parent:${p.id}`, name: p.full_name || p.relationship || "Parent" })),
            ...(children || []).map((c, i) => ({ owner: `child:${c.id}`, name: c.preferred_name || c.first_name || c.full_name || `Child ${i + 1}` })),
          ].flatMap(({ owner, name }) =>
            (documentsByOwner[owner] || [])
              .filter((d) => d.file_url)
              .map((d) => ({
                id: d.id,
                label: `${name} · ${String(d.document_type || "Document").replace(/_/g, " ")}${
                  d.original_filename ? ` (${d.original_filename})` : ""
                }`,
              }))
          )}
        />
        </TabErrorBoundary>
      )}

      {activeTab === "meetings" && <MeetingsPanel familyId={family.id} notes={caseNotes} />}

      {activeTab === "history" && <ActivityFeed familyId={family.id} onGoToTab={(tab, schoolId) => goToTab(tab, schoolId)} />}

      {activeTab === "documents" && (
        <div className="family-detail-stack">
          <DocumentVaultPanel
            parents={parents}
            familyChildren={children}
            documentsByOwner={documentsByOwner}
            accountHolderRole={accountHolderRole}
            userId={family.account_user_id}
            onChanged={refreshFamilyAndTouch}
          />
        </div>
      )}

      {activeTab === "accounting" && (
        <div className="family-detail-stack">
          <AccountingRecordsPanel familyId={family.id} onGoToApplications={() => setActiveTab("applications")} />
          <FamilyBalanceSummary
            familyId={family.id}
            payments={payments}
            billTo={(namedParents[0] || (parents || [])[0])?.full_name || family.family_name || family.name || "Family"}
            onGoToApplications={() => setActiveTab("applications")}
          />
          <PaymentsPanel
            familyId={family.id}
            payments={payments}
            membershipType={family.membership_type}
            childCount={children.length}
            billTo={(namedParents[0] || (parents || [])[0])?.full_name || family.family_name || family.name || "Family"}
            onPaymentsChange={(next) => setDetail((d) => (d ? { ...d, payments: next } : d))}
          />
        </div>
      )}
      {guideEmail && (
        <div className="guide-email-scrim" onMouseDown={() => setGuideEmail(null)}>
          <div className="guide-email-box" onMouseDown={(e) => e.stopPropagation()}>
            <div className="guide-email-head">
              <strong>Email to {guideEmail.schoolName}</strong>
              <span>It's written for you. Check it, then press Send — the task ticks off by itself.</span>
            </div>
            <EmailComposer
              familyId={family.id}
              familyName={guideEmail.familyName}
              childLines={guideEmail.childLines}
              staffName={guideEmail.staffName}
              familyAddress={guideEmail.familyAddress}
              childRows={children}
              dubaiFrom={guideEmail.dubaiFrom}
              dubaiUntil={guideEmail.dubaiUntil}
              initial={guideEmail.initial}
              onSent={handleGuideEmailSent}
              onClose={() => setGuideEmail(null)}
            />
          </div>
        </div>
      )}
      <TaskGuide
        step={searchParams.get("step")}
        school={searchParams.get("school")}
        tab={searchParams.get("tab") === "invoices" ? "accounting" : searchParams.get("tab")}
        taskId={searchParams.get("task")}
        onAction={handleGuideAction}
      />
    </div>
  );
}
