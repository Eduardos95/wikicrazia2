import { describe, expect, it } from 'vitest';
import { canParticipate, categoryFromTags, safeSourceUrl, validatePost } from './social-rules';
describe('Social access boundaries', () => {
  it('requires an account and accepted rules to participate', () => {
    expect(canParticipate(undefined, true)).toBe(false);
    expect(canParticipate('user-1', false)).toBe(false);
    expect(canParticipate('user-1', true)).toBe(true);
  });
  it('accepts content up to 5000 characters and rejects empty or longer content', () => {
    expect(validatePost('   ')).not.toBeNull();
    expect(validatePost('a'.repeat(5000))).toBeNull();
    expect(validatePost('a'.repeat(5001))).not.toBeNull();
  });
  it('rejects script URLs and embedded credentials', () => {
    expect(safeSourceUrl('javascript:alert(1)')).toBeNull();
    expect(safeSourceUrl('https://user:password@example.org')).toBeNull();
    expect(safeSourceUrl('https://www.camera.it')).toBe('https://www.camera.it/');
  });
  it('derives the topic from a hashtag and defaults to Politica', () => {
    expect(categoryFromTags('Più fondi per il clima #Ambiente')).toBe('Ambiente');
    expect(categoryFromTags('serve trasparenza #diritti!')).toBe('Diritti');
    expect(categoryFromTags('#AmbienteMarino non è un tema')).toBe('Politica');
    expect(categoryFromTags('nessun tema')).toBe('Politica');
  });
});
