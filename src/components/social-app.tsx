import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { ArrowRight, Landmark, Loader2, ShieldCheck } from 'lucide-react';
import { LovableMark } from '@lovable.dev/cloud-auth-js/react';
import { lovable } from '@/integrations/lovable';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { postsOptions } from '@/lib/posts.functions';
import { verificaPost } from '@/lib/factcheck.functions';
import { canParticipate, categoryFromTags, safeSourceUrl, validatePost } from '@/lib/social-rules';
import { toast } from 'sonner';

/**
 * Wikicrazia è un solo social. L'interfaccia è l'app in /prototipo-originale.html
 * (Home "La piazza", Dialogo, Esplora, Agisci, Account); questo componente è l'host:
 * possiede account, consenso e dati in Cloud e li passa all'app con un ponte
 * postMessage (stessa origine). Niente barre, ricerche o feed doppi.
 */
type Tab = 'home' | 'dialogo' | 'cerca' | 'profilo';
type Feed = 'foryou' | 'saved';
type Args = Record<string, unknown>;

function publicName(user: User | null) { const value: unknown = user?.user_metadata['display_name'] ?? user?.user_metadata['full_name']; return typeof value === 'string' && value.trim() ? value.trim().slice(0, 60) : 'Cittadino'; }
function GoogleMark() { return <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>; }

export function SocialApp({ tab = 'home', feed = 'foryou' }: { tab?: Tab; feed?: Feed }) {
  const { data: posts } = useSuspenseQuery(postsOptions);
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [consent, setConsent] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [modal, setModal] = useState<'login' | 'consent' | null>(null);
  const [signup, setSignup] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [reactions, setReactions] = useState<{ post_id: string; kind: string }[]>([]);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(0);
  const deepLinkDone = useRef(false);

  useEffect(() => {
    let alive = true;
    const apply = async (next: User | null) => {
      if (!alive) return;
      setUser(next); setConsent(false); setReactions([]);
      if (next) {
        const [c, r] = await Promise.all([supabase.from('consents').select('user_id').eq('user_id', next.id).maybeSingle(), supabase.from('reactions').select('post_id,kind').eq('user_id', next.id)]);
        if (alive) { setConsent(Boolean(c.data)); setReactions(r.data ?? []); }
      }
      if (alive) setAuthReady(true);
    };
    void supabase.auth.getSession().then(({ data }) => apply(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') { setResetting(true); setModal('login'); }
      setTimeout(() => { void apply(session?.user ?? null); }, 0);
    });
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, []);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['posts'] });
  const requireAccess = () => {
    if (!authReady) { toast('Verifica dell’account in corso…'); return false; }
    if (!user) { setModal('login'); return false; }
    if (!canParticipate(user.id, consent)) { setModal('consent'); return false; }
    return true;
  };
  const authenticate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setBusy(true); setAuthError('');
    const form = new FormData(e.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    try {
      if (resetting) {
        const { error } = await supabase.auth.updateUser({ password }); if (error) throw error;
        toast.success('Password aggiornata.'); setResetting(false); setModal(null);
      } else if (recovery) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin }); if (error) throw error;
        toast.success('Se l’account esiste, riceverai un’email per reimpostare la password.');
      } else if (signup) {
        const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin, data: { display_name: String(form.get('name') ?? 'Cittadino').trim() } } });
        if (error) throw error;
        toast.success('Controlla la tua email e conferma l’account prima di accedere.'); setSignup(false);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) throw error;
        setModal(null); toast.success('Bentornato in Wikicrazia.');
      }
    } catch { setAuthError(signup ? 'Registrazione non riuscita. Verifica i dati o prova un’altra password.' : 'Accesso non riuscito. Controlla email, password e conferma dell’account.'); }
    finally { setBusy(false); }
  };
  const oauth = async (provider: 'google' | 'lovable') => {
    setBusy(true); setAuthError('');
    try { const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin }); if (result.error) throw result.error; if (!result.redirected) setModal(null); }
    catch { setAuthError('Il servizio di accesso non è disponibile. Riprova.'); } finally { setBusy(false); }
  };
  const acceptConsent = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (!user) return; setBusy(true);
    const { error } = await supabase.from('consents').insert({ user_id: user.id, adult_declared: true });
    setBusy(false); if (error) { toast.error('Non è stato possibile salvare il consenso.'); return; }
    setConsent(true); setModal(null); toast.success('Ora puoi partecipare alla discussione.');
  };

  // Operazioni richieste dall'app: stessi controlli (consenso, proprietà) e stesso Cloud per tutti.
  const ops = useRef<(op: string, args: Args) => Promise<unknown>>(async () => null);
  ops.current = async (op, args) => {
    const text = (key: string) => (typeof args[key] === 'string' ? (args[key] as string) : '');
    const gate = () => { if (!requireAccess() || !user) throw new Error('auth'); return user; };
    switch (op) {
      case 'login': if (!user) setModal('login'); else if (!consent) setModal('consent'); return null;
      case 'logout': { const { error } = await supabase.auth.signOut(); if (error) throw new Error('logout'); toast.success('Hai effettuato l’uscita.'); return null; }
      case 'setName': {
        gate(); const name = text('name').trim().slice(0, 60); if (!name) throw new Error('invalid');
        const { error } = await supabase.auth.updateUser({ data: { display_name: name } }); if (error) throw new Error('name'); return null;
      }
      case 'publish': {
        const u = gate(); const value = text('body').trim(); if (validatePost(value)) throw new Error('invalid');
        const { error } = await supabase.from('posts').insert({ user_id: u.id, author: publicName(u), category: categoryFromTags(value), body: value });
        if (error) throw new Error('publish'); await refresh(); return null;
      }
      case 'react': {
        const u = gate(); const postId = text('postId'); const kind = args['kind'] === 'save' ? 'save' : 'like';
        const exists = reactions.some(r => r.post_id === postId && r.kind === kind);
        const { error } = exists ? await supabase.from('reactions').delete().eq('post_id', postId).eq('user_id', u.id).eq('kind', kind) : await supabase.from('reactions').insert({ post_id: postId, user_id: u.id, kind });
        if (error) throw new Error('react');
        setReactions(prev => exists ? prev.filter(r => !(r.post_id === postId && r.kind === kind)) : [...prev, { post_id: postId, kind }]);
        return { on: !exists };
      }
      case 'comments': {
        const { data, error } = await supabase.from('comments').select('id,author,body,user_id,created_at').eq('post_id', text('postId')).order('created_at');
        if (error) throw new Error('comments'); return data ?? [];
      }
      case 'comment': {
        const u = gate(); const value = text('body').trim(); if (!value || value.length > 2000) throw new Error('invalid');
        const { data, error } = await supabase.from('comments').insert({ post_id: text('postId'), user_id: u.id, author: publicName(u), body: value }).select('id,author,body,user_id,created_at').single();
        if (error) throw new Error('comment'); await refresh(); return data;
      }
      case 'editPost': {
        const u = gate(); const value = text('body').trim(); if (validatePost(value)) throw new Error('invalid');
        const { error } = await supabase.from('posts').update({ body: value }).eq('id', text('postId')).eq('user_id', u.id);
        if (error) throw new Error('edit'); await refresh(); return null;
      }
      case 'deletePost': {
        const u = gate(); const { error } = await supabase.from('posts').delete().eq('id', text('postId')).eq('user_id', u.id);
        if (error) throw new Error('delete'); await refresh(); return null;
      }
      case 'factcheck': {
        gate(); const value = text('body').trim(); const dossierId = text('dossierId');
        if (value.length < 20 || value.length > 1500) throw new Error('invalid');
        return await verificaPost({ data: { testo: value, ...(dossierId ? { dossierId } : {}) } });
      }
      default: throw new Error('unknown');
    }
  };

  const toFrame = (message: Record<string, unknown>) => frameRef.current?.contentWindow?.postMessage({ wk: 'piazza', ...message }, window.location.origin);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const frame = frameRef.current?.contentWindow;
      if (!frame || e.source !== frame || e.origin !== window.location.origin) return;
      const m = e.data as { wk?: unknown; type?: unknown; id?: unknown; op?: unknown; args?: unknown } | null;
      if (!m || m.wk !== 'lab') return;
      if (m.type === 'ready') { setReady(n => n + 1); return; }
      if (m.type !== 'req' || typeof m.id !== 'number' || typeof m.op !== 'string') return;
      const id = m.id;
      const reply = (ok: boolean, data: unknown, error?: string) => frame.postMessage({ wk: 'piazza', type: 'res', id, ok, data, error }, window.location.origin);
      const args = m.args && typeof m.args === 'object' ? (m.args as Args) : {};
      ops.current(m.op, args).then(data => reply(true, data ?? null), (err: unknown) => reply(false, null, err instanceof Error && err.message === 'auth' ? 'auth' : 'error'));
    };
    window.addEventListener('message', onMessage);
    toFrame({ type: 'hello' }); // l'app può essere già caricata prima dell'idratazione
    return () => window.removeEventListener('message', onMessage);
  }, []);
  // Stato condiviso: account, consenso, reazioni e discussioni.
  useEffect(() => {
    if (!ready || !authReady) return;
    toFrame({
      type: 'state', user: user ? { id: user.id, name: publicName(user) } : null, consent, reactions,
      posts: posts.map(p => ({ id: p.id, user_id: p.user_id, author: p.author, category: p.category, body: p.body, source_title: p.source_title, source_url: p.source_url, editorial: p.editorial, created_at: p.created_at, comments: p.comments.length })),
    });
    const link = /^#discussione-([0-9a-f-]{36})$/i.exec(window.location.hash);
    if (link && !deepLinkDone.current) { deepLinkDone.current = true; toFrame({ type: 'open', postId: link[1] }); }
  }, [ready, authReady, user, consent, reactions, posts]);
  // La pagina scelta (Home, Dialogo, Esplora, Salvati, Account) è solo la sezione di apertura dello stesso social.
  useEffect(() => { if (ready) toFrame({ type: 'go', tab, feed }); }, [ready, tab, feed]);

  return <div className="social-shell">
    <iframe ref={frameRef} title="Wikicrazia" className="social-frame" src="/prototipo-originale.html" onLoad={() => toFrame({ type: 'hello' })} sandbox="allow-scripts allow-same-origin allow-downloads allow-popups allow-popups-to-escape-sandbox" />
    <noscript><main className="document-page"><h1>Wikicrazia</h1><p>Per partecipare serve JavaScript. Discussioni recenti:</p>{posts.slice(0, 30).map(p => <article key={p.id}><h2>{p.author}</h2><p>{p.body}</p>{safeSourceUrl(p.source_url ?? '') && <p><a href={safeSourceUrl(p.source_url ?? '') ?? '#'}>{p.source_title ?? p.source_url}</a></p>}</article>)}</main></noscript>
    <Dialog open={modal !== null} onOpenChange={open => { if (!open) { setModal(null); setAuthError(''); } }}><DialogContent className="auth-dialog"><div className="modal-brand"><Landmark />Wikicrazia.</div><DialogTitle>{modal === 'consent' ? 'Prima di entrare nel confronto' : resetting ? 'Scegli una nuova password' : recovery ? 'Ritrova il tuo account' : signup ? 'Porta la tua voce in Wikicrazia' : 'Bentornato in Wikicrazia'}</DialogTitle><DialogDescription>{modal === 'consent' ? 'La partecipazione richiede rispetto delle persone e responsabilità.' : 'Un account personale. Nessuna verifica SPID/CIE simulata.'}</DialogDescription>{modal === 'consent' ? <form className="auth-form" onSubmit={acceptConsent}><label className="consent-line"><input type="checkbox" required/>Dichiaro di avere almeno 18 anni.</label><label className="consent-line"><input type="checkbox" required/><span>Ho letto le <Link to="/regole" onClick={() => setModal(null)}>regole e l’informativa privacy</Link>. Accetto di rispettare gli altri, non pubblicare minacce e distinguere fatti e opinioni.</span></label><Button disabled={busy} type="submit">Accetto e partecipo<ArrowRight /></Button></form> : <><form onSubmit={authenticate} className="auth-form">{signup && <label>Nome pubblico<input className="form-input" name="name" required maxLength={60} autoComplete="nickname" placeholder="Il nome che vuoi mostrare"/></label>}{!resetting && <label>Email<input className="form-input" name="email" type="email" required autoComplete="email" placeholder="nome@esempio.it"/></label>}{!recovery && <label>{resetting ? 'Nuova password' : 'Password'}<input className="form-input" name="password" type="password" required minLength={signup || resetting ? 8 : 1} autoComplete={signup || resetting ? 'new-password' : 'current-password'} placeholder={signup ? 'Almeno 8 caratteri' : 'La tua password'}/></label>}{authError && <p className="form-error" role="alert">{authError}</p>}<Button disabled={busy} type="submit">{busy && <Loader2 className="animate-spin"/>}{resetting ? 'Salva password' : recovery ? 'Invia email di recupero' : signup ? 'Crea account' : 'Accedi'}<ArrowRight /></Button></form>{!recovery && !resetting && <><div className="auth-divider">oppure</div><Button variant="outline" className="google-button" disabled={busy} onClick={() => void oauth('google')}><GoogleMark />Continua con Google</Button><Button variant="outline" disabled={busy} onClick={() => void oauth('lovable')}><LovableMark />Continua con Lovable</Button></>}{!resetting && <div className="auth-links"><Button variant="link" onClick={() => { setSignup(v => !v); setRecovery(false); setAuthError(''); }}>{signup ? 'Hai un account? Accedi' : 'Non hai un account? Registrati'}</Button>{!signup && <Button variant="link" onClick={() => setRecovery(v => !v)}>{recovery ? 'Torna all’accesso' : 'Password dimenticata?'}</Button>}</div>}<p className="auth-note"><ShieldCheck />Email e accessi restano privati. SPID/CIE richiedono un gestore accreditato e non sono ancora disponibili.</p></>}</DialogContent></Dialog>
  </div>;
}
