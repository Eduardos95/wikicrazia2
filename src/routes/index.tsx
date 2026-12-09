import { createFileRoute } from "@tanstack/react-router";
import { SocialApp } from '@/components/social-app';
import { postsOptions } from '@/lib/posts.functions';
export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: 'Wikicrazia — La piazza politica' },
    { name: 'description', content: 'Uno spazio indipendente per discutere di politica, confrontare idee e leggere fonti ufficiali.' },
    { property: 'og:title', content: 'Wikicrazia — La piazza politica' },
    { property: 'og:description', content: 'Idee, fatti e persone. La politica comincia dal confronto.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(postsOptions),
  component: Index,
});
function Index() {
  return <SocialApp />;
}
