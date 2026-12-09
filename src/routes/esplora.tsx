import { createFileRoute } from '@tanstack/react-router';
import { SocialApp } from '@/components/social-app';
import { postsOptions } from '@/lib/posts.functions';
export const Route = createFileRoute('/esplora')({
  head: () => ({ meta: [
    { title: 'Esplora istituzioni e fonti — Wikicrazia' },
    { name: 'description', content: 'Camera, Senato, Parlamento europeo e legislazione: le fonti pubbliche per orientarsi nella politica.' },
    { property: 'og:title', content: 'Esplora istituzioni e fonti — Wikicrazia' },
    { property: 'og:description', content: 'Parti dai fatti: accedi alle fonti ufficiali italiane ed europee.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(postsOptions),
  component: () => <SocialApp tab="cerca" />,
});