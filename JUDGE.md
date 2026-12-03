# JUDGE Verification Guide — Praman Creative ACP & Deliverable QA

1. Run unit tests: `npm test`.
2. Health Check: `GET /api/health`.
3. Deliverable QA Check: `POST /api/evaluate` -> runs sanctions, GLEIF corporate check, FakeWatch domain check, and 651B WASM comparison.
4. Live Telegraph Escrow Receipts: `GET /api/telegraph-receipts` -> inspects real `CONTRACT_OBLIGATION_AUDIT_GENERAL` paid Escrow receipts.
