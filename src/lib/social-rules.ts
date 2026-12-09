export const topics = ['Tutti', 'Istituzioni', 'Europa', 'Diritti', 'Ambiente', 'Lavoro'];
export function validatePost(body: string) {
  const length = body.trim().length;
  if (length < 1) return 'Scrivi qualcosa prima di pubblicare.';
  if (length > 5000) return 'Il messaggio può contenere al massimo 5.000 caratteri.';
  return null;
}
export function canParticipate(userId: string | undefined, consent: boolean) {
  return Boolean(userId && consent);
}
export function safeSourceUrl(value: string) {
  if (!value.trim()) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
/** Il tema di una discussione si sceglie con un hashtag (#Ambiente); senza hashtag resta "Politica". */
export function categoryFromTags(text: string) {
  return topics.slice(1).find(t => new RegExp(`#${t}(?![\\p{L}\\d])`, 'iu').test(text)) ?? 'Politica';
}
