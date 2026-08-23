import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ChecklistPanel from '../src/components/ChecklistPanel';

describe('ChecklistPanel', () => {
  it('renders all 10 fields as unanswered (⬜) when checklist is empty', () => {
    render(<ChecklistPanel checklist={{}} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(10);
    items.forEach((item) => {
      expect(item.textContent.startsWith('⬜')).toBe(true);
    });
  });

  it('shows a field as answered (✅) with its value when set', () => {
    render(<ChecklistPanel checklist={{ dailyBias: 'bullish', confluencias: 3 }} />);
    const items = screen.getAllByRole('listitem');
    expect(items[0].textContent).toContain('✅');
    expect(items[0].textContent).toContain('Daily Bias');
    expect(items[0].textContent).toContain('bullish');
  });

  it('treats sweepLiquidez=false as answered, not unanswered', () => {
    render(<ChecklistPanel checklist={{ sweepLiquidez: false }} />);
    const items = screen.getAllByRole('listitem');
    const sweepItem = items.find((item) => item.textContent.includes('Sweep de Liquidez'));
    expect(sweepItem.textContent.startsWith('✅')).toBe(true);
    expect(sweepItem.textContent).toContain('No');
  });

  it('renders fields in the same order as the backend checklist flow', () => {
    render(<ChecklistPanel checklist={{}} />);
    const items = screen.getAllByRole('listitem');
    const labels = items.map((item) => item.textContent.replace(/^[⬜✅]\s*/, ''));
    expect(labels[0]).toBe('Daily Bias');
    expect(labels[labels.length - 1]).toBe('FOMO');
  });
});
