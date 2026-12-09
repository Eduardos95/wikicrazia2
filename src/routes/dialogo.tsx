import { createFileRoute } from '@tanstack/react-router';
import { SocialApp } from '@/components/social-app';
import { postsOptions } from '@/lib/posts.functions';
export const Route = createFileRoute('/dialogo')({
  head: () => ({ meta: [
    { title: 'Dialogo della comunità — Wikicrazia' },
    { name: 'description', content: 'Confronta punti di vista e apri una discussione politica rispettosa nella comunità Wikicrazia.' },
    { property: 'og:title', content: 'Dialogo della comunità — Wikicrazia' },
    { property: 'og:description', content: 'Le discussioni e le idee aperte dai cittadini.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(postsOptions),
  component: () => <SocialApp tab="dialogo" />,
});