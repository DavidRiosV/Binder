import { describe, it, expect, beforeAll } from 'vitest';
import { latinName, loadNames } from '../src/lib/latinName.js';

describe('latinName', () => {
  beforeAll(() => loadNames());
  it('traduce el Pokémon y conserva el sufijo', () => {
    expect(latinName('ミミッキュ')).toBe('Mimikyu');
    expect(latinName('ミミッキュV')).toBe('Mimikyu V');
    expect(latinName('ミミッキュＶＭＡＸ')).toBe('Mimikyu VMAX');
    expect(latinName('ミュウex')).toBe('Mew ex');
    expect(latinName('ゲンガー&ミミッキュGX')).toBe('Gengar & Mimikyu GX');
  });
  it('entiende prefijos, coreano y chino', () => {
    expect(latinName('ロケット団のミミッキュ')).toBe("Team Rocket's Mimikyu");
    expect(latinName('かがやくゲッコウガ')).toBe('Radiant Greninja');
    expect(latinName('따라큐 V')).toBe('Mimikyu V');
    expect(latinName('謎擬Q')).toBe('Mimikyu');
  });
  it('deja igual lo que no puede traducir entero', () => {
    expect(latinName('リーリエのピッピex')).toBe('リーリエのピッピex');
    expect(latinName('Pikachu')).toBe('Pikachu');
  });
});
