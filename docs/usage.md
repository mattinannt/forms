# Using Forms

## Build and share

Create an account with a username and a password of at least 12 characters. Use a password manager. Usernames are case insensitive. There is no email reset flow.

1. Choose **New form**, then select a template or **Start from scratch**.
2. Enter a title and description. Pick a cover and add questions. Each choice needs a unique label on its own line. Ratings range from 1 to 5.
3. Choose **Preview** to try it. Preview answers stay in your browser. **Save draft** keeps changes private to your workspace.
4. Select **Publish**, then **Copy link**. Anyone with the link can submit without an account. Publishing again updates the same link. A visitor with an older revision will be asked to reload.
5. Open **Responses** to review submissions or **Export CSV** to download all pages.

Closing stops new submissions. Publish again to reopen. Archiving takes a form out of the active list and disables its link. Restoring keeps the responses and leaves the form unpublished.

## Work with a team

Create or switch workspaces from the menu next to the logo. Ask colleagues to register on the same server and confirm their exact usernames before adding them in **Team & API**.

| Role      | Read drafts and responses, export | Build, publish and archive | Manage members |
| --------- | --------------------------------- | -------------------------- | -------------- |
| Owner     | Yes                               | Yes                        | Yes            |
| Editor    | Yes                               | Yes                        | No             |
| Viewer    | Yes                               | No                         | No             |
| Suspended | No                                | No                         | No             |

Suspension applies to subsequent requests, including personal tokens. Already downloaded data remains with the recipient.

## Responses and privacy

Explain why you collect data and who will see it. Public links allow repeated submissions. The application stores answers, submission time, request ID, revision and historical question definitions. IP addresses are used for temporary rate limiting. Hosting providers may keep separate logs.

Individual responses retain their original labels. CSV columns use stable question IDs internally and the earliest submitted label for display. Multi-select answers are separated by a semicolon. CSV exports prefix formula-like cells with an apostrophe. Use the JSON API if you need exact values. Treat free text as untrusted input.
