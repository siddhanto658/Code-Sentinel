# CodeSentinel

AI-assisted code vulnerability scanner that analyzes source snippets for security flaws (OWASP/CWE), explains exploit scenarios, and suggests patched code with a side-by-side diff view.

<div align="center">

![CodeSentinel](Screenshot%202026-02-22%20205051.png)

</div>

---

## Features

- **AI-Powered Security Triage** — Uses Groq (`llama-3.3-70b-versatile`) for structured CWE vulnerability analysis and patch suggestions
- **Hacker Mode** — Toggles between a strict SAST auditor persona and an adversarial Red Team perspective
- **Pre-Loaded Demo Examples** — SQL Injection, XSS, Hardcoded Secrets, Command Injection, Path Traversal, and a Secure baseline
- **Audit, Patch & Diff Tabs** — Review findings, copy remediated code, and compare original vs patched snippets side-by-side
- **Local Scan History & Auto-Save** — Persists recent scans (up to 20 entries) safely in `localStorage`
- **Automated Test Suite** — Unit and React component tests powered by Vitest + React Testing Library

---

## Security Model & Limitations

> **Important Distinction (Demo Triage Tool vs Production SAST):**
> - **Not a replacement for deterministic SAST:** LLM-based analysis complements—but does not replace—deterministic static analyzers (`Semgrep`, `Bandit`, `CodeQL`) and dependency scanners (`npm audit`, `Trivy`). Always verify generated patches before merging.
> - **Client-Side API Key Handling (BYOK / Local Dev):** Because Vite injects `VITE_*` variables into the client bundle, `VITE_GROQ_API_KEY` is intended strictly for **local development or bring-your-own-key demos**. For multi-user public deployments, move API calls behind a backend proxy or serverless function so keys are never exposed in browser network requests.

---

## Quick Start

### Prerequisites

- Node.js 18+
- Groq API Key from [console.groq.com/keys](https://console.groq.com/keys)

### Installation

```bash
git clone https://github.com/siddhanto658/Code-Sentinel.git
cd Code-Sentinel
npm install
```

### Configuration

```bash
cp .env.example .env
```

Set your key in `.env`:

```env
VITE_GROQ_API_KEY=your_groq_api_key_here
```

### Run & Verify

```bash
npm run dev       # Start dev server on http://localhost:3000
npm run typecheck # Run TypeScript compiler check
npm test          # Run Vitest unit & component tests
npm run build     # Build production bundle
```

---

## Demo Examples Included

| Example | Language | Description |
|---|---|---|
| SQL Injection | Python | Unparameterized string-formatted SQL query |
| XSS | JavaScript | Reflected HTML output without escaping |
| Hardcoded Secrets | Python | API keys and DB credentials in source |
| Command Injection | Python | Unsanitized input passed to `os.system` / `subprocess` |
| Path Traversal | Python | Unvalidated filename passed to `send_from_directory` |
| Secure Example | Python | Parameterized SQLite query baseline |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS
- **Build & Test:** Vite, Vitest, React Testing Library, jsdom
- **AI Inference:** Groq Chat Completions (`llama-3.3-70b-versatile`; optional Gemini helper in `services/geminiService.ts`)

---

## Author

Built by **[siddhanto658](https://github.com/siddhanto658)** — MIT License
