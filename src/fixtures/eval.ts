/**
 * Hand-labelled SYNTHETIC notices for the dev-only eval route (/dev/eval). Each label is a sentence of the
 * notice that a complete checklist must cover. Riverbend University is fictional.
 */
import lostWallet from "../../fixtures/conformance/lost-wallet-right-quote.json";
import { CLEAN_NOTICE, CONTRADICTORY_NOTICE } from "./notices";

export interface EvalCase {
  id: string;
  title: string;
  notice: string;
  /** Sentences (verbatim substrings of the notice) that the checklist must cover. */
  labels: string[];
}

export const HOSTEL_NOTICE = `RIVERBEND UNIVERSITY — STUDENT AFFAIRS DIVISION
2026/2027 Hostel Accommodation: Application and Allocation

Applications for hostel accommodation open on 4 January 2027 on the student portal (portal.riverbend.example).
All applicants must complete the online hostel application form before 18 January 2027.
Each applicant must pay a non-refundable application fee of ₦3,500 through the bursary e-payment page.
Applicants must upload a recent passport photograph and a copy of their medical fitness certificate.
Students with a documented disability will be allocated ground-floor rooms and are exempt from the application fee.
Final-year students who have outstanding fees will not be allocated a room until the fees are cleared.
Allocation results will be published on the portal on 25 January 2027.
Successful applicants must pay the accommodation fee of ₦45,000 within seven days of the allocation results.
Room keys will be collected from the Hall Warden's office on presentation of the payment receipt.
Students who do not pay within seven days will lose their allocation.
Cooking in the rooms is not allowed.
For enquiries, email hostels@riverbend.example.`;

export const EVAL_CASES: EvalCase[] = [
  {
    id: "riverbend-registration",
    title: "Registration notice (7 labelled steps, ~1,000 characters)",
    notice: CLEAN_NOTICE,
    labels: [
      "All 200-level students must complete course registration",
      "Students must pay the registration fee of ₦25,000",
      "Every student must upload a scanned copy of the payment receipt",
      "Students are required to bring a printed copy of their course form",
      "Students on full scholarship are exempt from paying the registration fee",
      "Students with outstanding results must visit the Examinations Office",
      "Late registration is allowed from 13 December 2026",
    ],
  },
  {
    id: "riverbend-hostel",
    title: "Hostel notice (10 labelled steps, ~1,500 characters)",
    notice: HOSTEL_NOTICE,
    labels: [
      "Applications for hostel accommodation open on 4 January 2027",
      "All applicants must complete the online hostel application form",
      "Each applicant must pay a non-refundable application fee of ₦3,500",
      "Applicants must upload a recent passport photograph",
      "Students with a documented disability will be allocated ground-floor rooms",
      "Final-year students who have outstanding fees will not be allocated",
      "Successful applicants must pay the accommodation fee of ₦45,000",
      "Room keys will be collected from the Hall Warden's office",
      "Students who do not pay within seven days will lose their allocation",
      "Cooking in the rooms is not allowed",
    ],
  },
  {
    id: "lost-wallet",
    title: "Lost-wallet notice (F1 regression, 1 labelled step)",
    notice: lostWallet.notice,
    labels: ["If any of the students finds the wallet, they are requested to hand it back"],
  },
  {
    id: "contradictory",
    title: "Contradictory notice (2 labelled steps)",
    notice: CONTRADICTORY_NOTICE,
    labels: [
      "Every student must bring the original admission letter",
      "The original admission letter is not required for students admitted through direct entry",
    ],
  },
];
