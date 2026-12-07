# groofai migration

- [x] Import application, routes, calculations, translations, and styles.
- [x] Restore schema and sign-in methods in Lovable Cloud.
- [x] Verify roof questionnaire → results → Cloud write; remove test report.
- [x] Run 81 unit tests and verify live Gemini chat and photo recommendations.
- [x] Replace missing image and preserve original photos as project-owned assets.
- [ ] Import existing reports and admin roles — awaiting CSV/JSON exports.
- [ ] Import existing users and verify first-login/password setup — awaiting user export.
- [x] Verify admin dashboard create/read/delete with a temporary test account; remove temporary role.
- [ ] Verify Google sign-in with the owner account — requires account owner sign-in.
- [ ] Update user's existing GitHub repository — requires user's Git setup or manual transfer; no repository URL or connection supplied.

- [x] Add and verify electricity bill scanning in Advisor Step 2.
- [x] Move scanning to Bill Analyzer, preserve Advisor progress, add local estimates/history, and verify the round trip.

## User-specific chatbot integration
- [ ] Persist private summaries from Results, Advisor, and Bill Analyzer using existing auth.
- [ ] Read fresh owner-only summaries in chat and clear context on identity changes.
- [ ] Verify synchronization, missing-data behavior, and cross-user isolation.
