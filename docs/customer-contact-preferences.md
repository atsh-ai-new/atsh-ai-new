# Optional customer contact preferences

The account registration form never requires a WhatsApp number. WhatsApp is
separate from device notification permission and email verification. A phone
number is stored only when the customer gives explicit WhatsApp consent for
request follow-up. Egyptian local and Arabic-digit formats are normalized;
international numbers can include a country code. An authenticated and
email-verified customer can later edit or withdraw the preference. Withdrawal
deletes the number and consent row, not the account or project.

The Clients → Requests/Projects workspaces read preferences for the specific
project's linked active, verified customer account. Matching by email alone
never grants access. Staff need customer permissions and the relevant task or
order assignment; account owners and customer-scoped admins retain full queue
scope. The contact does not appear in global lists, chat payloads or public
responses. Staff can check whether consent is current. Outbound WhatsApp from the panel
is not available until a verified connector exists; no manual send action is added.

The existing company Messenger page is a manual customer-initiated link, not
an account connection. This change does not use Meta APIs, store personal
profile links, install webhooks or automatically message a customer.

## Local verification

Run `node --test test/customer-contact-preferences.test.js` in the backend for
normalization tests. For Playwright, use a disposable loopback-only PostgreSQL
instance and the application with its existing project-acceptance migration
applied. Run the backend from its working directory with
`node --import ./test/fixtures/record-customer-registration.mjs src/server.js`
and set the fake `BREVO_API_KEY=local-fake-brevo`,
`ATSH_TEST_REGISTRATION_EMAIL_LOG` to a temporary local file, and the local
`PUBLIC_SITE_URL`. Set `ATSH_TEST_OWNER_EMAIL`,
`ATSH_TEST_OWNER_PASSWORD`, `DATABASE_URL` and the same recorder path in the
browser test environment, then run the dedicated
`e2e/customer-contact-preferences.spec.ts`. The test recorder accepts only
fixture email domains and the browser asserts no WhatsApp or Messenger requests.
