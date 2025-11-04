#AI Governance Oracle
========================================

Introduction
------------
AI Governance Oracle is a decentralized application that accepts governance proposals from users, automatically evaluates them with AI validators, and surfaces transparent, tamper‑resistant evaluation results on GenLayer. The project demonstrates an end‑to‑end flow: wallet connection, proposal submission, on‑chain storage, background AI evaluation, and a modern dashboard for viewing scores and reasoning.

Core Capabilities
-----------------
- Submit proposals with a title and rich description
- Automatic AI evaluation (Impact, Ethics, Feasibility) with overall score
- Real‑time UI: optimistic insert + polling until evaluation is available
- Proposal list with All/Mine tabs and Status/Time filters
- Detail Drawer showing full description, submitter, timestamps, and AI reasoning
- Accessible theming with CSS variables; respects system light/dark mode

System Architecture
-------------------
This monorepo contains two parts:

- `contracts/` (smart contract)
  - `AIGovernance.py` – GenLayer Python contract defining storage and write/read methods.
  - Public write: `submit_proposal(title: str, description: str) -> str`
    - Stores the proposal under a unique `proposal_id` derived from an incrementing counter
    - Submitter is captured from `gl.message.sender_address` (no need to pass it from frontend)
    - Triggers an automatic evaluation routine; results persisted to storage when available
  - Public reads (representative): `get_proposal`, `get_evaluation`, `get_proposal_ids`, `get_total_proposals`

- `frontend/` (web app)
  - Next.js 15 + React 18 + TailwindCSS
  - Wallet: RainbowKit + Wagmi; chain client via GenLayerJS
  - Contract helpers in `frontend/lib/contract.ts` and clients in `frontend/lib/glClient.ts`
  - Modern UI patterns (Framer Motion for drawer, React Hook Form + Zod for validation)

On‑Chain Data Model
-------------------
Contract stores two primary maps:
- `proposals: TreeMap[str, Proposal]` where `Proposal` contains `{ title, description, submitter, timestamp, status }`
- `evaluations: TreeMap[str, Evaluation]` where `Evaluation` includes `{ impact_score, ethics_score, feasibility_score, reasoning, timestamp }`

Typical Flow
------------
1. User connects a wallet (MetaMask/WalletConnect supported)
2. User submits a proposal with title and description
3. Contract assigns `proposal_id` (e.g., `prop_12`), stores the proposal, status: `evaluating`
4. Contract triggers AI evaluation; when done, writes evaluation and flips status to `evaluated`
5. Frontend immediately inserts the proposal optimistically and polls for evaluation availability

Frontend Overview
-----------------
Key files:
- `app/page.tsx` – primary screen (form, list, filters, drawer)
- `app/components/ScoreStripe.tsx` – Overall score banner (+ optional chips)
- `app/components/ProposalDrawer.tsx` – Right‑hand drawer for details & reasoning
- `app/ThemeWrapper.tsx` – Applies system theme & `data-theme`
- `app/globals.css` – CSS variables and utility classes (`--bg`, `--fg`, `--fg-muted`, `--accent`, `--card-bg`, `--card-border`)
- `lib/contract.ts` – `readContract`, `writeContract`, `waitForTransactionReceipt` (kept for future), address resolution
- `lib/glClient.ts`, `lib/genlayer.ts` – GenLayer client wiring and helpers

Theming & Accessibility
-----------------------
- Color palette expressed via CSS variables; automatically adapts to system light/dark
- Muted text utility `text-muted` for secondary labels and timestamps
- Card surface variables `bg-card` and `border-card` for consistent neutral surfaces

Wallets & Chain
---------------
- Wagmi + RainbowKit provide wallet UI and connection state
- GenLayerJS provides chain configuration and contract read/write APIs
- Auto switch to Studio test network when the user connects, with graceful fallback

Error Handling
--------------
- User‑visible errors are concise (e.g., missing wallet, invalid address)
- Console noise trimmed; only critical errors are left in `lib/contract.ts`
- Optimistic UI ensures the app remains responsive even if receipt waiting is delayed

Repository Structure
--------------------
```
ai-governance-oracle/
├─ contracts/
│  └─ AIGovernance.py
├─ frontend/
│  ├─ app/
│  │  ├─ components/
│  │  │  ├─ ProposalDrawer.tsx
│  │  │  └─ ScoreStripe.tsx
│  │  ├─ ThemeWrapper.tsx
│  │  ├─ globals.css
│  │  ├─ layout.tsx
│  │  ├─ not-found.tsx
│  │  └─ page.tsx
│  ├─ lib/
│  │  ├─ contract.ts
│  │  ├─ genlayer.ts
│  │  └─ glClient.ts
│  ├─ shims/
│  │  └─ porto-internal.js
│  ├─ package.json, next.config.js, tailwind.config.ts, tsconfig.json, ...
└─ README.md, LICENSE
```

Getting Started
---------------
Prerequisites
- Node.js ≥ 18
- npm (or pnpm/yarn if preferred)

Development
```
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

Environment Variables (Optional)
Create `frontend/.env.local` for overrides (defaults are embedded for convenience):
```
NEXT_PUBLIC_CONTRACT_ADDRESS=0x52a1B4f42f4b749BaFDBAcD8874805fd365b4f4F
NEXT_PUBLIC_GENLAYER_RPC_URL=https://studio.genlayer.com/api
NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID=your_wc_project_id
```

Production Build
```
cd frontend
npm run build
npm start
```

Smart Contract API (Essentials)
-------------------------------
Write
- `submit_proposal(title: str, description: str) -> str`
  - Returns `proposal_id` and schedules AI evaluation
  - Submitter is automatically derived from the message sender

Read (representative)
- `get_total_proposals() -> u256`
- `get_proposal_ids() -> list[str]`
- `get_proposal(id: str) -> Proposal`
- `get_evaluation(id: str) -> Evaluation`

Security & Trust
----------------
- Proposal submitter captured on‑chain via `gl.message.sender_address`
- Evaluation writes are recorded on‑chain for transparency
- Frontend never sends private keys; it uses wallet providers via standard EIP‑1193

UX Details
----------
- Optimistic insert: new proposals appear immediately with `evaluating` status
- Polling fetches evaluation data and upgrades status to `evaluated`
- Drawer uses Framer Motion for smooth, accessible animation
- Form validation via React Hook Form + Zod (title/description minimums)

Troubleshooting
---------------
- Cannot connect to GenLayer RPC: verify `NEXT_PUBLIC_GENLAYER_RPC_URL` or network connectivity
- Contract address invalid: ensure `NEXT_PUBLIC_CONTRACT_ADDRESS` is a 42‑char hex with `0x`
- Wallet connection issues: confirm you are on the Studio test network; the app prompts to add/switch

Roadmap (Suggested)
-------------------
- Batch evaluation retries with exponential backoff on-chain
- Versioned evaluations and reviewer set proofs
- Exportable reports (PDF/JSON) and shareable links
- Role‑based access for stewards/validators

Contributing
------------
PRs are welcome. Please propose changes via issues first for larger features.

License
-------
MIT. See `LICENSE`.

Scoring Model
-------------
Each proposal is scored along three axes, each in the 0–100 range:
- Impact – projected positive/negative externalities and reach
- Ethics – alignment with safety, fairness, and governance principles
- Feasibility – technical and organizational practicality

Overall Score is computed as a simple arithmetic mean and rounded to an integer:
```
overall = round((impact + ethics + feasibility) / 3)
```

Scoring Mechanics (Detailed)
----------------------------
Validation and normalization are applied to ensure consistency:

- Input range: all axis scores must be integers in [0, 100]. Values outside the range are clamped.
- Missing values: evaluation is considered incomplete and is not stored.
- Overall score: computed after clamping and then rounded to nearest integer.

Weighted variant (optional):
```
overall = round((wImpact*impact + wEthics*ethics + wFeasibility*feasibility) / (wImpact + wEthics + wFeasibility))
```
Default weights are 1:1:1. If you want to change them later, implement constants in the contract or pass policy via a governance upgrade.

Qualitative bands (used for badge/chip colors in UI):
- 80–100 → Excellent (green)
- 60–79  → Moderate (yellow)
- 0–59   → Needs improvement (red)

Pseudocode (contract‑side checks):
```
scores = { impact, ethics, feasibility }
for each s in scores: s = clamp(int(s), 0, 100)
overall = round((scores.impact + scores.ethics + scores.feasibility)/3)
store Evaluation { ...scores, reasoning, timestamp }
update Proposal.status = "evaluated"
```

Evaluation output shape (JSON example stored via `evaluations[proposal_id]`):
```json
{
  "impact_score": 85,
  "ethics_score": 90,
  "feasibility_score": 75,
  "reasoning": "The proposal reduces operational risk while improving access...", 
  // length: 150-600 words
  "timestamp": "2025-11-04T10:42:00Z"
}
```

Worked example:
```
impact = 83, ethics = 90, feasibility = 75
overall = round((83 + 90 + 75) / 3) = round(248/3) = round(82.666..) = 83
```

Evaluation Criteria (summarized)
- Scores must be integers in [0, 100] (impact_score, ethics_score, feasibility_score)
- Reasoning must be well‑formed text with 150–600 words
- Reasoning should justify each axis and cite assumptions/risks

Evaluation Lifecycle
--------------------
1. Submit: `submit_proposal(title, description)` stores a `Proposal` and returns `proposal_id`
2. Auto‑Evaluate: contract invokes the AI evaluation routine (non‑comparative equivalence principle)
3. Persist: `Evaluation` written to storage; proposal status → `evaluated`
4. Surface: frontend polls `get_evaluation(id)` and updates UI

Failure Handling
----------------
- If evaluation fails (timeouts, provider errors), the proposal remains in `evaluating` status; users can resubmit or try again later.
- Frontend displays an informative state and continues polling with backoff.

Anti‑Spam & Limits (recommended)
--------------------------------
- Rate‑limit writes per address in the contract or via allowlist (out of scope for this demo).
- Enforce title/description minimum lengths (implemented in the UI via Zod).

Gas & Transaction Notes
-----------------------
- `submit_proposal` is a simple storage write; value is `0n` from the dApp.
- Frontend no longer blocks on FINALIZED; it proceeds optimistically and reconciles once evaluations appear.

Glossary
--------
- Proposal: governance item submitted by a user
- Evaluation: AI‑generated assessment with three scores + reasoning
- Equivalence Principle (non‑comparative): evaluate an item on absolute axes without pairwise comparisons

References
----------
- GenLayer docs: `https://docs.genlayer.io`
- Intelligent Contracts & Equivalence Principle (background)

Development (quick)
-------------------
```bash
cd frontend
npm install
npm run dev
```

Build
-----
```bash
cd frontend
npm run build
npm start
```

Contributing
------------
Contributions are welcome via PRs.
