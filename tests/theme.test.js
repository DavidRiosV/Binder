import { describe, it, expect } from 'vitest';
import { inkOn } from '../src/lib/theme.js';

describe('inkOn', () => {
  it('texto oscuro sobre colores claros y claro sobre oscuros', () => {
    expect(inkOn('#f2b630')).toBe('#14161c');
    expect(inkOn('#1d2a44')).toBe('#ffffff');
  });
});
