import { createFileRoute } from '@tanstack/react-router';
import { SocialApp } from '@/components/social-app';
import { postsOptions } from '@/lib/posts.functions';
export const Route = createFileRoute('/salvati')({
  head: () => ({ meta: [
    { title: 'Le tue discussioni salvate — Wikicrazia' },
    { name: 'description', content: 'Ritrova le discussioni politiche e le fonti che hai salvato nel tuo account personale.' },
    { property: 'og:title', content: 'Le tue discussioni salvate — Wikicrazia' },
    { property: 'og:description', content: 'Le idee e le fonti che vuoi ritrovare.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(postsOptions),
  component: () => <SocialApp feed="saved" />,
});