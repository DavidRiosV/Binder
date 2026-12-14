import { describe, it, expect } from 'vitest';
import { normalize, findPokemon, generationOf, GENERATIONS } from '../src/lib/pokedex.js';

const SPECIES = [
  { id: 25, name: 'pikachu' }, { id: 29, name: 'nidoran-f' }, { id: 122, name: 'mr-mime' },
  { id: 778, name: 'mimikyu' }, { id: 6, name: 'charizard' }, { id: 1025, name: 'pecharunt' },
];

describe('pokedex', () => {
  it('normalize quita mayúsculas, tildes y símbolos', () => {
    expect(normalize('Mr. Mime')).toBe('mrmime');
    expect(normalize('Pokémon')).toBe('pokemon');
    expect(normalize('  MIMIKYU ')).toBe('mimikyu');
  });
  it('encuentra un Pokémon por su nombre, aunque se escriba distinto', () => {
    expect(findPokemon('Mimikyu', SPECIES)?.id).toBe(778);
    expect(findPokemon('mr mime', SPECIES)?.id).toBe(122);
    expect(findPokemon('Pikachu', SPECIES)?.id).toBe(25);
  });
  it('acepta el número de la Pokédex', () => {
    expect(findPokemon('#6', SPECIES)?.id).toBe(6);
    expect(findPokemon('1025', SPECIES)?.id).toBe(1025);
  });
  it('quita sufijos de carta como ex, V o VMAX', () => {
    expect(findPokemon('Charizard ex', SPECIES)?.id).toBe(6);
    expect(findPokemon('Pikachu VMAX', SPECIES)?.id).toBe(25);
  });
  it('devuelve null si no es un Pokémon (entrenadores, energías)', () => {
    expect(findPokemon('Profesor Oak', SPECIES)).toBeNull();
    expect(findPokemon('', SPECIES)).toBeNull();
  });
  it('sabe la generación de cada número', () => {
    expect(GENERATIONS).toHaveLength(9);
    expect(generationOf(1)).toBe(1);
    expect(generationOf(152)).toBe(2);
    expect(generationOf(778)).toBe(7);
    expect(generationOf(1025)).toBe(9);
  });
});
