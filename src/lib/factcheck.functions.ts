import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { RisultatoFactCheck } from '@/lib/factcheck';

/**
 * Fact-check dei post. Solo per account con consenso (come pubblicare), così il costo dell'IA
 * non è esposto a chiamate anonime. Il modello non può citare nulla fuori da src/data/archivio.json:
 * vedi src/lib/factcheck.ts (prompt, validazione, scarto di fonti e cifre inventate).
 */
const GATEWAY = 'https://ai.gateway.lovable.dev/v1/chat/completions';
const MODELLO = process.env['FACTCHECK_MODEL'] || 'google/gemini-3.7-flash';
const FINESTRA_MS = 10 * 60 * 1000;
const MAX_NELLA_FINESTRA = 8;

// Limite per istanza (best effort: su più istanze serverless il limite reale è più largo). Il limite vero è quello del gateway.
const chiamate = new Map<string, number[]>();
function entroLimite(userId: string, adesso = Date.now()): boolean {
  const recenti = (chiamate.get(userId) ?? []).filter(t => adesso - t < FINESTRA_MS);
  if (recenti.length >= MAX_NELLA_FINESTRA) { chiamate.set(userId, recenti); return false; }
  recenti.push(adesso); chiamate.set(userId, recenti);
  if (chiamate.size > 5000) for (const [k, v] of chiamate) if (!v.some(t => adesso - t < FINESTRA_MS)) chiamate.delete(k);
  return true;
}

const input = z.object({
  testo: z.string().trim().min(20, 'Scrivi almeno 20 caratteri.').max(1500, 'Massimo 1500 caratteri.'),
  dossierId: z.string().regex(/^[a-z0-9-]{1,40}$/).optional(),
});

async function chiediAlModello(system: string, user: string, apiKey: string): Promise<string> {
  const res = await fetch(GATEWAY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: MODELLO, temperature: 0.1, max_tokens: 1400, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`gateway ${res.status}`);
  const json = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
  const contenuto = json.choices?.[0]?.message?.content;
  if (typeof contenuto !== 'string' || !contenuto.trim()) throw new Error('risposta vuota');
  return contenuto;
}

export const verificaPost = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(input)
  .handler(async ({ data, context }): Promise<RisultatoFactCheck> => {
    const fc = await import('@/lib/factcheck');
    const { data: consenso, error } = await context.supabase.from('consents').select('user_id').eq('user_id', context.userId).maybeSingle();
    if (error || !consenso) throw new Error('Per verificare un post accetta prima le regole di partecipazione.');

    return fc.verifica(data.testo, data.dossierId, {
      apiKey: process.env['LOVABLE_API_KEY'],
      modello: MODELLO,
      entroLimite: () => entroLimite(context.userId),
      chiedi: async (system, user) => {
        try { return await chiediAlModello(system, user, process.env['LOVABLE_API_KEY'] ?? ''); }
        catch (e) { console.error('[factcheck] IA non disponibile:', e instanceof Error ? e.message : 'errore'); throw e; }
      },
    });
  });
