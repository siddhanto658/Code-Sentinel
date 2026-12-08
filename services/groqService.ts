import { SecurityReport, Vulnerability } from "../types";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const VALID_SEVERITIES = new Set<Vulnerability["severity"]>(["Critical", "High", "Medium", "Low"]);

export function parseSecurityReport(content: string, originalCode: string): SecurityReport {
  const withoutFences = content.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
  const jsonMatch = withoutFences.match(/\{[\s\S]*\}/);

  if (!jsonMatch) {
    const lower = content.toLowerCase();
    const isSecure =
      lower.includes("no vulnerabilities") ||
      lower.includes("no security") ||
      (lower.includes("secure") && !lower.includes("insecure"));

    return {
      isSecure,
      score: isSecure ? 85 : 50,
      vulnerabilities: [],
      fixedCode: originalCode,
      summary: content.trim().slice(0, 500) || "Analysis completed.",
    };
  }

  const raw = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
  const rawScore = typeof raw.score === "number" ? raw.score : Number(raw.score);
  const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : 50;

  const rawVulns = Array.isArray(raw.vulnerabilities) ? raw.vulnerabilities : [];
  const vulnerabilities: Vulnerability[] = rawVulns
    .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === "object"))
    .map((v) => {
      const sev = typeof v.severity === "string" && VALID_SEVERITIES.has(v.severity as Vulnerability["severity"])
        ? (v.severity as Vulnerability["severity"])
        : "Medium";

      return {
        type: typeof v.type === "string" && v.type.trim() ? v.type.trim() : "Security Issue",
        severity: sev,
        cweId: typeof v.cweId === "string" && v.cweId.trim() ? v.cweId.trim() : "CWE-Unknown",
        description: typeof v.description === "string" ? v.description.trim() : "",
        exploitScenario: typeof v.exploitScenario === "string" ? v.exploitScenario.trim() : "",
      };
    });

  const isSecure =
    typeof raw.isSecure === "boolean" ? raw.isSecure : vulnerabilities.length === 0;

  return {
    isSecure,
    score,
    vulnerabilities,
    fixedCode: typeof raw.fixedCode === "string" && raw.fixedCode.length > 0 ? raw.fixedCode : originalCode,
    summary: typeof raw.summary === "string" && raw.summary.trim() ? raw.summary.trim() : "Security scan complete.",
  };
}

export const analyzeCodeSecurity = async (
  code: string,
  hackerMode: boolean,
  options?: { apiKey?: string; fetchImpl?: typeof fetch }
): Promise<SecurityReport> => {
  if (!code.trim()) {
    throw new Error("Source code cannot be empty.");
  }

  const apiKey = options?.apiKey ?? import.meta.env.VITE_GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("API Key not found. Please set VITE_GROQ_API_KEY in your .env file.");
  }

  const fetchImpl = options?.fetchImpl ?? fetch;

  const persona = hackerMode
    ? "You are an aggressive Red Team Security Researcher. Analyze code ruthlessly. Use hacking slang where appropriate but keep the technical details accurate. Explain exploits as if you are teaching someone how to break the system."
    : "You are a Senior Application Security Engineer (SAST). Analyze the code strictly for security vulnerabilities based on OWASP Top 10 and CWE standards.";

  const prompt = `
    Analyze the following source code for security vulnerabilities.

    Source Code:
    \`\`\`
    ${code}
    \`\`\`

    IMPORTANT: You MUST respond with ONLY a valid JSON object. No other text.

    Format:
    {
      "isSecure": boolean,
      "score": number (0-100),
      "vulnerabilities": [
        {
          "type": "string",
          "severity": "Critical" | "High" | "Medium" | "Low",
          "cweId": "string",
          "description": "string",
          "exploitScenario": "string"
        }
      ],
      "fixedCode": "string",
      "summary": "string"
    }
  `;

  const response = await fetchImpl(GROQ_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages: [
        { role: "system", content: persona },
        { role: "user", content: prompt },
      ],
      temperature: 0.1,
      max_tokens: 8192,
    }),
  });

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(errorBody.error?.message || `API request failed (${response.status})`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("Empty response from Groq API.");
  }

  return parseSecurityReport(content, code);
};
