# Customer chat channel routing

The existing reply box at the bottom of a customer's conversation shows channel
checkboxes in Requests, Projects and the customer-conversation workspace.
Available channels are selected initially. Staff may turn individual channels
off for the current reply. Before anything is sent, the box displays the
selected destinations and email sender and requires an explicit confirmation.
A receipt reports each channel separately; provider acceptance is not inbox
delivery. This composer sends text only. Existing internal attachment flows
are not changed.

- **Within the platform:** Only a project with a linked active, verified account
  is offered as an actual customer inbox destination. The existing project
  message, notification and outbox use one transaction. If the new channel menu
  is unavailable, the legacy in-platform conversation remains usable without
  creating a new external channel.
- **Email:** Uses the saved project recipient; a linked account's current
  verified email must match. Before verified settlement:
  `ATSH AI | المبيعات <sales@atsh-ai.com>`. After verified settlement:
  `ATSH AI | الدعم <support@atsh-ai.com>`. The same address is the Reply-To.
  Independently verify exact senders in Brevo before setting
  `ATSH_SALES_EMAIL_VERIFIED=true` and/or `ATSH_SUPPORT_EMAIL_VERIFIED=true`.
  Both flags default off; an unavailable profile never falls back to the other
  profile or to info. Sign-up, password resets and the separate legacy order
  mail path retain their existing transport profiles.
- **WhatsApp and Messenger:** Unavailable without an official verified business
  connector and verified customer linkage/consent. Saving a WhatsApp preference
  does not enable outbound send or prove number ownership. No manual handoff,
  footer, separate WhatsApp sender identity, personal account or fake delivery.
- **Payments:** Support requires one unambiguous current linked accepted quote,
  signed contract and an entirely reconciled verified invoice schedule.
  Project approval/stage, unrelated or noncurrent quotes, pending, partial,
  void or inconsistent payments do not unlock Support. Refunds and chargebacks
  aren't modeled by the current ledger; a reversal that's not reflected in it
  can't change routing automatically.

Server-side customer permission and full-queue owner/admin scope or a matching
staff task/order assignment are required on each read and dispatch. Confirmations
are signed for the actor, project, channel and current destination, expire in
ten minutes, and are rechecked immediately before channel dispatch. Signed
destination data is not persisted. The database receipt prevents repeated use
of the same dispatch ID, including concurrent requests and response retries.
Rate limits apply in the shared database: up to 80 attempted replies per
actor/hour, no more than 20 emails per actor/hour or five per project/15
minutes. Hitting the email quota is an email-only outcome. Audit records
store the actor, project, receipt, channel statuses and sender profile,
but not the recipient or message. Existing customer chat history retains
its own content. Unknown provider status is not automatically retried.

## Local verification only

Use disposable loopback-only PostgreSQL and application, with existing
project-acceptance and notification migrations applied. Configure local
owner login and exact local allowed origin. In the backend set the fake
`BREVO_API_KEY=local-fake-brevo`, both sender flags and temporary
`ATSH_TEST_BREVO_OUTPUT` file, and start with
`node --import ./test/fixtures/record-brevo.mjs src/server.js`.
The fake rejects non-test addresses and blocks external traffic. In the
frontend set `ATSH_TEST_OWNER_EMAIL`, `ATSH_TEST_OWNER_PASSWORD`,
`ATSH_TEST_BREVO_OUTPUT`, and the same local `DATABASE_URL`; run
`npx playwright test e2e/unified-journey-messages.spec.ts` on desktop
and mobile. Do not use this fixture or its outputs with production data.
