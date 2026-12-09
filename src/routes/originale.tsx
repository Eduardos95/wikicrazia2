import { createFileRoute, redirect } from '@tanstack/react-router';
// Il Laboratorio non è più un posto a parte: Wikicrazia è un solo social. I vecchi link tornano alla home.
export const Route = createFileRoute('/originale')({
  beforeLoad: () => { throw redirect({ to: '/' }); },
});
