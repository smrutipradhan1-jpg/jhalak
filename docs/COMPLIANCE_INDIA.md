# Running a video platform in India: what the law expects

This is a working summary to brief your lawyer, **not legal advice**. Rules change often, so confirm every item with a technology lawyer before launch.

## 1. IT Rules 2021 (intermediary rules, as amended)

| Requirement | How Jhalak handles it | Your action |
|---|---|---|
| Publish terms, privacy policy and user rules in English or any 8th Schedule language | Draft pages in `docs/legal/`. Links are in the app's Me tab and the Pro screen. | Lawyer review, translate into the main languages, host at your domain |
| Appoint a **Grievance Officer**, publish their name and contact | Me → Grievance Officer form; tickets go to Console → Grievances | Name a real person and publish their name and email |
| Acknowledge complaints within **24 hours** and resolve within **15 days** | The console tracks the deadline for each ticket and flags overdue ones | Staff the queue every day |
| Removal requests about prohibited content: **72 hours** | Category "content_removal" uses the 72-hour deadline | |
| Nudity, sexual content, impersonation or morphed images of the complainant: remove within **24 hours** | Category "intimate_imagery"/"impersonation" uses a 24-hour deadline. Reports with these reasons are sorted to the top. | |
| Government or court orders: act within **36 hours** | Not automated | Set up a legal@ inbox and a named owner |
| Keep removed content and related records for **180 days** | Removed reels are marked "removed", not deleted. There's an audit log. | Configure storage lifecycle rules to match |
| Users can appeal to the **Grievance Appellate Committee** within 30 days | | Mention GAC in the grievance replies and terms |
| Child sexual abuse material: report and remove | Child-safety reports hide the reel at once | Integrate hash matching (e.g. a CSAM hash-matching service) before scale, and report to NCRB/NCMEC as required |

### Once you reach 50 lakh (5 million) registered users in India

You become a "Significant Social Media Intermediary". That means:
- a resident **Chief Compliance Officer**, **Nodal Contact Person** and **Resident Grievance Officer**, all based in India
- **monthly compliance reports** (complaints received and action taken)
- a physical contact address in India
- voluntary user verification
- proactive tools for certain harmful content

Plan hiring for this before you get close.

### AI-generated content

MeitY proposed rules in 2025 requiring labels on synthetic or AI-generated media. **Check whether they are final and what they require.** Jhalak already labels AI-dubbed reels "AI-dubbed" to viewers and stores an `ai_dubbed` flag.

## 2. Digital Personal Data Protection Act 2023 and DPDP Rules 2025

| Requirement | How Jhalak handles it | Your action |
|---|---|---|
| Clear notice and consent for personal data | Privacy policy draft | Show a short consent notice at sign-up, in the user's language |
| Users can access, correct and **erase** data | Me → Delete account erases profile data and hides reels | Add a data-export request path (email is fine at first) |
| **Children under 18: verifiable parental consent**, no tracking or targeted ads | Year of birth is collected; minimum age is a console setting (default 13) | Add a parental-consent flow for 13–17, or set the minimum age to 18 at launch. Don't target ads at minors. |
| Data breach: notify the Data Protection Board and affected users | | Write an incident plan |
| Obligations phase in over time | | Confirm the current deadlines with your lawyer |

## 3. Other must-dos

- **SMS OTP:** TRAI's DLT rules mean your SMS sender ID and OTP template must be registered with a telecom operator. MSG91 and similar providers help with this.
- **Music:** trending audio needs licences (IPRS and PPL in India, plus label deals). Until you have them, allow only original audio and royalty-free tracks.
- **GST:** subscriptions are taxable services, so register for GST. App Store and Play prices include tax. Check how the stores handle it in India.
- **Payments and tips:** use an RBI-authorised payment aggregator. Tips paid out to creators may need TDS and KYC checks.
- **Company:** incorporate (e.g. a Private Limited company) before signing store, payment and storage contracts.
- **Store policies:** both stores require user-generated-content apps to have reporting, blocking, a way to contact you, and published content rules. This app has reporting, blocking and the grievance form. Publish the community guidelines before you submit.
