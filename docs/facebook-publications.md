# Organic ATSH AI Page publication

An owner can open **انشر على فيسبوك** in the existing package editor or custom
system list, inspect the saved public offer, photo, Page and links, and then
explicitly confirm a single public post. The app never posts on preview,
saving an offer, bulk updates, or a failed retry. This integration does not
create advertisements, use Instagram/Messenger, or contact any customer.

The Page ID is fixed to `61587637301618`. The API requires the owner and product
permission, same-origin mutation, a fresh server-signed preview, current offer
visibility, and the same effective price and picture at the time of send.
Public package links use the same canonical built-in aliases as the website.
The system link is the ordinary `/ar/catalog/<slug>` preview (not fullscreen
or embedded), alongside the official custom pricing link. Licensed-copy
prices are the website's public prices, displayed before taxes, additions,
and hosting. Quote-only offers do not display a numeric price.

Only uploaded approved public site images, current public curated covers or
the website's labelled brand artwork are eligible. The server downloads the
same fixed-origin image, verifies its size/type and sends a normalized JPEG
through the Meta Page Photos endpoint. There are no browser-held tokens.
The unique receipt prevents duplicate sends for the same visible offer
snapshot and blocks automatic retries when provider outcome is uncertain.
Public post links are emitted only for a confirmed Page-specific post ID.
After an uncertain outcome, verify the Page before any new publication.

## Setup gate

Leave `ATSH_META_PAGE_PUBLISH_READY=false` until separately verifying the
actual Page token, licensed account operation and Meta permissions
(`pages_manage_posts`, `pages_read_engagement`, `pages_show_list` and the
Page's Create Content task). Enter the selected, supported Graph version
and Page token through the production secret manager. No credentials are
created by this feature. The token is rechecked against the fixed Page
before any post request. The confirmation is disabled when setup is missing.

## Test only

Run the browser spec against a disposable local PostgreSQL and the actual
admin application. Launch the backend with
`node --import ./test/fixtures/fake-facebook-publication.mjs src/server.js`,
a temporary `ATSH_TEST_META_POSTS` path, `ATSH_META_PAGE_TOKEN=fake-test-meta`,
`ATSH_META_GRAPH_VERSION=v27.0` and the local readiness flag. Set the fake
record path, local database URL, `ATSH_TEST_OWNER_EMAIL` and
`ATSH_TEST_OWNER_PASSWORD` for `e2e/facebook-publications.spec.ts`.
The fixture blocks all external fetches; no public post is generated.

A success response with only a valid decimal-string photo ID is stored internally and checked
using Meta's [Photo](https://developers.facebook.com/docs/graph-api/reference/photo/) and
[Post](https://developers.facebook.com/docs/graph-api/reference/post/) reads. Both must identify
the same verified Page; the linked story must be published and not hidden. The app never
issues another publish request for that reserved revision. A missing ID, a mismatch, or an
inconclusive response stays unconfirmed for manual reconciliation. No Post/Photo API response
or token is logged, and the photo ID is not exposed through the admin response.
