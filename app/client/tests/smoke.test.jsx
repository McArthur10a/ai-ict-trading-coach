import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../src/App';

describe('App smoke test', () => {
  it('renders the app title', () => {
    render(<App />);
    expect(screen.getByText('AI Trading Coach')).toBeInTheDocument();
  });
});
