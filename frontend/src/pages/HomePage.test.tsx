import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { HomePage } from './HomePage';

it('explains what a flag means', () => {
  render(<HomePage />);
  expect(screen.getByRole('heading', { name: 'TenderLens' })).toBeDefined();
  expect(screen.getByText(/worth a human look/)).toBeDefined();
});
