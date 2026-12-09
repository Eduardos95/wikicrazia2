import { createFileRoute } from '@tanstack/react-router';
import { SocialApp } from '@/components/social-app';
import { postsOptions } from '@/lib/posts.functions';
export const Route = createFileRoute('/profilo')({
  head: () => ({ meta: [
    { title: 'Il tuo profilo personale — Wikicrazia' },
    { name: 'description', content: 'Gestisci il tuo nome pubblico e le discussioni pubblicate nella piazza politica Wikicrazia.' },
    { property: 'og:title', content: 'Il tuo profilo personale — Wikicrazia' },
    { property: 'og:description', content: 'La tua voce, il tuo account e le tue discussioni.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(postsOptions),
  component: () => <SocialApp tab="profilo" />,
});