# EquiVoice MVP specification
Approved by the product owner, December 2026. The product name is EquiVoice and the production address is https://equity.shauryaswebsites.com.

## Purpose and principles

### Our Purpose

We are encouraging expression without apprehension. Anonymity is the mechanism, not the purpose. Equity is the purpose.

### Our Guiding Principles
- “Everyone should feel empowered to express their preferences, and no one should be disadvantaged by who they are when a collective decision is made.”
- Constitution-inspired respect for freedom of expression, equal protection and individual liberty.
- Celebrate expression, not outcomes. Every participant's voice matters independently of the outcome.
- Inclusive participation over speed; no deadlines, forced completion, vote delegation or unilateral overrides.
- The privilege of starting a conversation does not confer power over its outcome.
- Facilitates preferences, not manufactures them: no defaults, favored option styling or implied winners.
- Administrative authority over the platform must not grant access to another participant's choices.
- Never retain unnecessary sensitive records; approved exception: identifiable unsealed drafts for cross-device continuity.

## Participants and access
- EquiVoice is Admin-only, with *server-enforced* central Page Access and a second verified Admin check.
- The creator is one participant, never a privileged moderator.
- All accounts with Admin status when a Topic is opened participate; this roster is frozen.
- Newly promoted Admins participate starting with the next Topic; an Admin losing access mid-Topic may block its completion until their access is restored (accepted limitation).
- At most one active Topic exists across the app.

## Topic and options phase
- Any Admin may open a Topic containing *one required plain-text title*. No topic description.
- Published Topic title is immutable; creator identity is not displayed or saved with the Topic.
- During options phase each participant sees **only their own options**, may add zero or more, edit, and remove their options even after indicating completion.
- Each option has a required plain-text title and optional plain-text description (maximum **500 characters**).
- Exact/near duplicates and differently described identical titles **remain separate**. Automatic merging is out of scope; potential future setting “Merge duplicates: Yes / No.”
- Display no authors. Remove option-owner identity when all have finished the phase.
- All participants independently indicate that they are done adding options; show only an aggregate count, never names.
- When all finish and the group has at least **two** options, lock options and begin voting automatically.
- If everyone finishes with fewer than two options, retain submitted options, reset all completion statuses and reopen contributions.

## Voting
- All options and descriptions are visible.
- Every participant receives **exactly 3 votes**, represented as 3 identical violet dots.
- Participants allocate 0 to 3 dots to any one option; all three must be assigned to seal.
- No preselected preferences. Anyone may vote for options they submitted.
- Each participant sees a stable, independently randomized option order across browsers and devices.
- Unsealed ballot allocations are automatically saved in the database and follow the user across devices. This is an explicit approved privacy compromise; never reveal another user's draft through the API.
- “Seal my ballot” is irreversible. Count atomically, mark the participant complete and permanently remove the identifiable draft from active tables.
- The sealed ballot is *not* retained as individual selections; only aggregate option counters and separate completion status remain.
- No intermediate results, votes by user, or author metadata are displayed.
- On sealing, show “Your voice counts! You've expressed what matters to you. Thank you for being part of this decision.” and “Your votes have been counted anonymously.”
- Aggregate voting progress shows “N of M completed”, without names, deadlines or pressure.
- Once everyone seals, the Topic is complete. Results list all options sorted by votes with identical violet dots, vote count and percentage; zero-vote options remain visible. Tie outcomes remain ties, and each tied first-place option is marked “Most preferred.” No runoff or creator override.

## Cancellation
- Any frozen participant with current Admin access may anonymously propose cancelling an open Topic.
- Cancellation is independent of participation and does not pause additions or voting.
- Every participant independently chooses equally prominent “Continue the Topic” or “Consent to cancellation”. No visible participation count or individual choice.
- Any “Continue” immediately rejects the proposal. Unanimous consent cancels and deletes options, descriptions, drafts, participation and partial tallies from active storage.
- If voting completes first, any pending cancellation proposal expires.
- Any one participant's nonresponse may keep a proposal pending. No forced cancellation.

## History
- Newest concluded Topics first; read-only expandable records.
- Completed: Topic title, dates, participant count, final options/descriptions and aggregate result counts/percentages. No creator, author or individual ballots.
- Cancelled: Topic title, opened/cancelled dates and cancellation status only. No option text, drafts, partial votes or participant identifiers.
- No search, export, filters or analytics in MVP.

## User experience and identity
- Primary name EquiVoice, tagline “Speak Freely. Decide with Equity.”
- Homepage empty state uses the three-stage decision journey indicator instead of repeating its wording in a separate paragraph.
- If an open Topic exists, show it first; Past Topics always accessible.
- Tile on the Shaurya's Websites landing page is Admin-only, with same copy, branding and three-dot emblem; navigation square likewise.
- Violet primary (#8075BA, deep #6357A3); complementary muted sage (#8C9E91), warm sand (#C2A58D), slate blue (#8796A8), dusty mauve (#B4A2AA) and neutral surfaces.
- Voting dots stay identical and neutral even when option illustrations use a diverse palette.
- No implementation-details notice about draft persistence inside voting. More technical privacy disclosures belong in separate privacy documentation.
- Option entry is continuous: the add form remains visible, saving clears the inputs and restores focus to the title, and previously added options remain editable without reopening the form.
- The footer opens an in-app “Purpose and Principles” dialog. Its contents come from this document's “Purpose and principles” section on GitHub, with a checked-in fallback, without navigating users away from EquiVoice.
- Shared central login, navigation launcher and feedback widget, inheriting EquiVoice's host palette. Feedback must never automatically capture private option or ballot fields.
- Accessible keyboard/touch/screen-reader operation, responsive layout and reduced motion.

## Security and release requirements
- Dedicated Cloudflare Worker + D1 database; enforce permissions before HTML, assets and APIs; fail closed when central authorization is unavailable.
- State-changing requests require same-origin and JSON; no trust in client-side identities or role flags.
- Topic creation, voting finalization, changes of phase and cancellation require atomic, guarded writes that survive concurrent browser requests.
- No APIs to fetch individual drafts other than the requesting participant's; no administrative tally override, option author reports or intermediate scores.
- Do not log vote selections or provide analytics capturing them.
- DB operators, backups, historical snapshots, and very small participant groups may expose inferable information. Post-seal anonymity is *data-level*, not cryptographic. Recovery retention must be documented and controlled.
- Test anonymous/nonadmin access, all Topic and phase rules, concurrent actions, duplicate sealing, cross-device drafts, cancellation and completed history before deploying.

## Decision journey indicator
- Informational, non-navigable three-stage indicator: Bring a topic to the table (creation); Share perspectives (options); Reach an equitable decision (voting and waiting for ballots). Completed results show all three stages checked. Cancelled topics do not show a completed journey.

## Collective results mosaic

Completed Topics display a directly labeled mosaic of equal-sized vote dots, with option-specific colors used only for aggregate results. Each option includes its title, description if present, count and percentage, including zero-vote options. All tied top options receive the Most preferred label. The completed journey is followed by “Your voice counts!” and “Everyone has had their opportunity to be heard.” before the Topic and mosaic. Colors do not encode participant identities or voting choices before completion.
