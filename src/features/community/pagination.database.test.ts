// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { integratedCommunityFixture } from '../../../tests/database/integrated-community-fixture.mjs';
import { programActor } from '../../../tests/database/program-fixture.mjs';
import { id } from '../../../tests/database/scoped-fixture.mjs';

const db = new PGlite();
const post = id(601);
const privatePost = id(602);
const createdAt = '2026-11-12T00:00:00Z';
type Cursor = { id: string; createdAt: string };
type Page = { comments?: Cursor[]; reports?: Cursor[]; notifications?: Cursor[]; nextCursor: Cursor | null };
const read = async (actor: number, workspace: string, action: string, input: Record<string, unknown> = {}) =>
  programActor(db, actor, 'authenticated', async () => (await db.query<{ value: Page }>(
    'SELECT public.community_portal($1,$2) AS value', [action, { ...input, workspace }],
  )).rows[0].value, actor === 11 ? 'aal2' : 'aal1');
const after = (cursor: Cursor) => ({ after_id: cursor.id, after_created_at: cursor.createdAt });

beforeAll(async () => {
  await integratedCommunityFixture(db);
  for (const name of ['phase1-role-vocabulary.sql', 'phase1-effective-account.sql', 'phase2-community-pagination.sql']) {
    await db.exec(await readFile('supabase/review-candidates/' + name, 'utf8'));
  }
  await db.query("INSERT INTO public.user_roles(user_id,role) VALUES($1,'content_admin') ON CONFLICT DO NOTHING", [id(11)]);
  await db.query("INSERT INTO ayuzee_private.community_moderators(user_id,workspace,audiences,active,expires_at) VALUES($1,'content_admin',ARRAY['public'],true,clock_timestamp()+interval '1 hour')", [id(11)]);
  await db.query(`INSERT INTO public.feed_posts(id,author_user_id,title,body,visibility) VALUES
    ($1,$3,'Public test thread','Synthetic public thread for page checks','public'),
    ($2,$3,'Private test thread','Synthetic private thread for page checks','patient')`, [post, privatePost, id(1)]);
  await db.query(`INSERT INTO public.feed_comments(post_id,user_id,body,created_at)
    SELECT $1,$2,'Synthetic reply '||number,$3 FROM generate_series(1,57) number`, [post, id(2), createdAt]);
  await db.query(`WITH posts AS (
      INSERT INTO public.feed_posts(author_user_id,title,body,visibility)
      SELECT $1,'Synthetic report target '||number,'Synthetic moderation sample text','public'
      FROM generate_series(1,57) number RETURNING id
    ) INSERT INTO public.community_reports(post_id,reporter_id,reason,created_at)
    SELECT id,$2,'Synthetic reason for moderation review',$3 FROM posts`, [id(1), id(2), createdAt]);
  await db.query(`INSERT INTO public.community_reports(post_id,reporter_id,reason,created_at)
    VALUES($1,$2,'Restricted audience report',$3)`, [privatePost, id(2), createdAt]);
  for (const owner of [id(1), id(2)]) await db.query(`INSERT INTO public.unified_notifications(user_id,title,source_module,source_id,source_url,created_at)
    SELECT $1,'Synthetic notification '||number,'beyond',$2,'/feed/'||$2,$3 FROM generate_series(1,57) number`, [owner, post, createdAt]);
}, 15000);
afterAll(() => db.close());

describe('community cursor pagination', { concurrent: false }, () => {
  it('returns the next replies once even when every reply shares one timestamp', async () => {
    const first = await read(1, 'patient', 'comments', { id: post });
    expect(first.comments).toHaveLength(50);
    expect(first.nextCursor).toEqual(expect.objectContaining({ id: first.comments?.[49].id }));
    if (!first.nextCursor) throw Error('Expected a continuation cursor');
    const next = await read(1, 'patient', 'comments', { id: post, ...after(first.nextCursor) });
    expect(next.comments).toHaveLength(7);
    expect(next.nextCursor).toBeNull();
    expect(new Set([...(first.comments ?? []), ...(next.comments ?? [])].map(row => row.id)).size).toBe(57);
  });

  it('keeps report pages inside the current moderator assignment and stable after decisions', async () => {
    const first = await read(11, 'content_admin', 'reports');
    expect(first.reports).toHaveLength(50);
    if (!first.nextCursor || !first.reports?.[0]) throw Error('Expected a moderation page');
    await db.query("UPDATE public.community_reports SET decision='dismiss' WHERE id=$1", [first.reports[0].id]);
    const next = await read(11, 'content_admin', 'reports', after(first.nextCursor));
    expect(next.reports).toHaveLength(7);
    expect(next.nextCursor).toBeNull();
    expect(new Set([...first.reports, ...(next.reports ?? [])].map(row => row.id)).size).toBe(57);
    await expect(read(1, 'patient', 'reports', after(first.nextCursor))).rejects.toMatchObject({ code: '42501' });
    await db.query('UPDATE ayuzee_private.community_moderators SET active=false WHERE user_id=$1', [id(11)]);
    await expect(read(11, 'content_admin', 'reports', after(first.nextCursor))).rejects.toMatchObject({ code: '42501' });
  });

  it('restricts notification pages to the authenticated recipient', async () => {
    const first = await read(1, 'patient', 'notifications');
    expect(first.notifications).toHaveLength(50);
    if (!first.nextCursor) throw Error('Expected notification continuation');
    const next = await read(1, 'patient', 'notifications', after(first.nextCursor));
    expect(next.notifications).toHaveLength(7);
    expect(next.nextCursor).toBeNull();
    const foreign = await db.query<{ id: string }>('SELECT id FROM public.unified_notifications WHERE user_id=$1', [id(2)]);
    const foreignIds = new Set(foreign.rows.map(row => row.id));
    expect([...(first.notifications ?? []), ...(next.notifications ?? [])].some(row => foreignIds.has(row.id))).toBe(false);
  });

  it('rejects partial cursor input and denies hidden threads even with a valid cursor', async () => {
    await expect(read(1, 'patient', 'comments', { id: post, after_id: id(900) })).rejects.toMatchObject({ code: '22023' });
    await db.query('UPDATE public.feed_posts SET community_hidden=true WHERE id=$1', [post]);
    await expect(read(1, 'patient', 'comments', { id: post, after_id: id(900), after_created_at: createdAt })).rejects.toMatchObject({ code: '42501' });
  });
});
