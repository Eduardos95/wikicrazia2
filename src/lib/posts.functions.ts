import { createServerFn } from '@tanstack/react-start';
import { queryOptions } from '@tanstack/react-query';

export const getPosts = createServerFn({ method: 'GET' }).handler(async () => {
  const { supabase } = await import('@/integrations/supabase/client');
  const { data, error } = await supabase.from('posts').select('id,user_id,author,category,body,source_title,source_url,image_url,editorial,created_at,comments(id)').order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error('Le discussioni non sono disponibili. Riprova tra poco.');
  return data ?? [];
});
export const postsOptions = queryOptions({ queryKey: ['posts'], queryFn: () => getPosts(), staleTime: 30_000 });
export type Post = Awaited<ReturnType<typeof getPosts>>[number];