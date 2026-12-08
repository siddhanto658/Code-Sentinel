import { describe, expect, it, vi } from 'vitest';
import { analyzeCodeSecurity, parseSecurityReport } from '../groqService';

describe('parseSecurityReport', () => {
  it('parses fenced JSON and clamps score between 0 and 100', () => {
    const raw = [
      '```json',
      JSON.stringify({
        isSecure: false,
        score: 140,
        vulnerabilities: [
          {
            type: 'SQL Injection',
            severity: 'Critical',
            cweId: 'CWE-89',
            description: 'Unsanitized string interpolation in SQL query.',
            exploitScenario: "' OR '1'='1",
          },
        ],
        fixedCode: 'cursor.execute("SELECT * FROM users WHERE username = ?", (username,))',
        summary: 'Found critical SQL injection.',
      }),
      '```',
    ].join('\n');

    const report = parseSecurityReport(raw, 'orig');
    expect(report.score).toBe(100);
    expect(report.isSecure).toBe(false);
    expect(report.vulnerabilities).toHaveLength(1);
    expect(report.vulnerabilities[0].cweId).toBe('CWE-89');
  });

  it('normalizes unknown severity levels to Medium and fills missing fixedCode', () => {
    const raw = JSON.stringify({
      score: -10,
      vulnerabilities: [{ type: 'Weak Hash', severity: 'Extreme', cweId: 'CWE-328' }],
      summary: 'Weak hashing detected.',
    });

    const report = parseSecurityReport(raw, 'original code');
    expect(report.score).toBe(0);
    expect(report.isSecure).toBe(false);
    expect(report.vulnerabilities[0].severity).toBe('Medium');
    expect(report.fixedCode).toBe('original code');
  });

  it('falls back cleanly when model returns plain text instead of JSON', () => {
    const secureReport = parseSecurityReport('No security vulnerabilities found in this snippet.', 'safe()');
    expect(secureReport.isSecure).toBe(true);
    expect(secureReport.score).toBe(85);
    expect(secureReport.fixedCode).toBe('safe()');

    const riskyReport = parseSecurityReport('This endpoint looks insecure due to injection.', 'bad()');
    expect(riskyReport.isSecure).toBe(false);
    expect(riskyReport.score).toBe(50);
  });
});

describe('analyzeCodeSecurity', () => {
  it('rejects empty code and missing API key before calling fetch', async () => {
    const mockFetch = vi.fn();
    await expect(analyzeCodeSecurity('   ', false, { apiKey: 'gsk_test', fetchImpl: mockFetch as unknown as typeof fetch })).rejects.toThrow(
      /empty/i
    );
    await expect(analyzeCodeSecurity('print(1)', false, { apiKey: '', fetchImpl: mockFetch as unknown as typeof fetch })).rejects.toThrow(
      /API Key/i
    );
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('sends Red Team prompt in hackerMode and returns parsed report', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  isSecure: false,
                  score: 20,
                  vulnerabilities: [
                    {
                      type: 'Command Injection',
                      severity: 'Critical',
                      cweId: 'CWE-78',
                      description: 'os.system executes shell string.',
                      exploitScenario: 'Pass "; rm -rf /"',
                    },
                  ],
                  fixedCode: 'subprocess.run(["ping", "-c", "1", host], check=True)',
                  summary: 'Shell execution allows arbitrary command execution.',
                }),
              },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const report = await analyzeCodeSecurity('os.system(x)', true, {
      apiKey: 'gsk_test_key',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const reqInit = mockFetch.mock.calls[0][1] as { body: string; headers: Record<string, string> };
    expect(reqInit.headers.Authorization).toBe('Bearer gsk_test_key');
    const body = JSON.parse(reqInit.body) as { messages: Array<{ role: string; content: string }> };
    expect(body.messages[0].content).toMatch(/Red Team/i);
    expect(report.score).toBe(20);
    expect(report.vulnerabilities[0].type).toBe('Command Injection');
  });

  it('throws upstream API error message on non-OK response', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Invalid API key' } }), { status: 401 })
    );

    await expect(
      analyzeCodeSecurity('print(1)', false, {
        apiKey: 'bad_key',
        fetchImpl: mockFetch as unknown as typeof fetch,
      })
    ).rejects.toThrow(/Invalid API key/i);
  });
});
