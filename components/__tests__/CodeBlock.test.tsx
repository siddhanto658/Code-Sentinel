import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import CodeBlock from '../CodeBlock';

describe('CodeBlock', () => {
  it('renders code text and optional label', () => {
    render(<CodeBlock code="const safe = true;" label="Patched" variant="secure" />);

    expect(screen.getByText('Patched')).toBeInTheDocument();
    expect(screen.getByText('const safe = true;')).toBeInTheDocument();
  });
});
