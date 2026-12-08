import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { demoExamples } from '../data/demoExamples';
import * as groqService from '../services/groqService';

vi.mock('../services/groqService', async (importOriginal) => {
  const actual = await importOriginal<typeof groqService>();
  return {
    ...actual,
    analyzeCodeSecurity: vi.fn(),
  };
});

describe('demoExamples', () => {
  it('contains unique IDs and non-empty samples including secure baseline', () => {
    const ids = demoExamples.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('sql-injection');
    expect(ids).toContain('secure-example');
    for (const demo of demoExamples) {
      expect(demo.code.trim().length).toBeGreaterThan(20);
    }
  });
});

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('recovers gracefully from corrupted localStorage history', () => {
    localStorage.setItem('codesentinel_history', '{invalid-json');
    render(<App />);

    expect(screen.getByText(/History \(0\)/)).toBeInTheDocument();
    expect(screen.getByText(/Ready to audit/i)).toBeInTheDocument();
  });

  it('allows selecting a demo example, running a scan, switching tabs, and recording history', async () => {
    const user = userEvent.setup();
    vi.mocked(groqService.analyzeCodeSecurity).mockResolvedValueOnce({
      isSecure: false,
      score: 25,
      vulnerabilities: [
        {
          type: 'Cross-Site Scripting (XSS)',
          severity: 'High',
          cweId: 'CWE-79',
          description: 'Unescaped query reflected into HTML response.',
          exploitScenario: 'Pass <script>alert(1)</script> in q param.',
        },
      ],
      fixedCode: 'res.send(escapeHtml(query));',
      summary: 'Reflected XSS vulnerability detected.',
    });

    render(<App />);

    await user.click(screen.getByRole('button', { name: /Demo Examples/i }));
    await user.click(screen.getByRole('button', { name: /Cross-Site Scripting/i }));
    expect(screen.getByLabelText(/Source code editor/i)).toHaveValue(demoExamples[1].code);

    await user.click(screen.getByLabelText('Hacker Mode'));
    await user.click(screen.getByRole('button', { name: /Scan for Vulnerabilities/i }));

    await waitFor(() => {
      expect(screen.getByText('Vulnerabilities Detected')).toBeInTheDocument();
    });

    expect(groqService.analyzeCodeSecurity).toHaveBeenCalledWith(demoExamples[1].code, true);
    expect(screen.getByText('25/100')).toBeInTheDocument();
    expect(screen.getByText('Reflected XSS vulnerability detected.')).toBeInTheDocument();
    expect(screen.getByText(/History \(1\)/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Patched Code/i }));
    expect(screen.getByText('res.send(escapeHtml(query));')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Diff View/i }));
    expect(screen.getByText(/Original \(Vulnerable\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Fixed \(Secure\)/i)).toBeInTheDocument();
  });

  it('renders error panel when security scan fails', async () => {
    const user = userEvent.setup();
    vi.mocked(groqService.analyzeCodeSecurity).mockRejectedValueOnce(new Error('API Key not found'));

    render(<App />);
    await user.click(screen.getByRole('button', { name: /Scan for Vulnerabilities/i }));

    await waitFor(() => {
      expect(screen.getByText('Analysis Failed')).toBeInTheDocument();
    });
    expect(screen.getByText('API Key not found')).toBeInTheDocument();
  });
});
