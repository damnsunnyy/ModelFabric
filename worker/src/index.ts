interface AiBinding { run(model: string, input: { messages: Msg[]; max_tokens?: number; temperature?: number }): Promise<unknown>; }
interface Env { AI: AiBinding; APP_ORIGIN: string; DEFAULT_MODEL: string; SUPABASE_URL: string; SUPABASE_ANON_KEY: string; OWNER_EMAIL?: string; }
type Msg = { role: 'user'|'assistant'|'system'; content: string };
const headers = (origin: string) => ({
  'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST,GET,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization', 'Vary': 'Origin'
});
function json(data: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(data), { status, headers: { ...headers(origin), 'Content-Type':'application/json' } });
}
function safeOrigin(request: Request, env: Env) {
  const origin = request.headers.get('Origin') || '';
  return origin === env.APP_ORIGIN || origin.endsWith('.pages.dev') ? origin : env.APP_ORIGIN;
}
async function verifyUser(request: Request, env: Env) {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i,'');
  if (!token) return false;
  const response = await fetch(env.SUPABASE_URL + '/auth/v1/user', {
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token }
  });
  if (!response.ok) return false;
  if (env.OWNER_EMAIL) {
    const user = await response.json() as { email?: string };
    return (user.email || '').toLowerCase() === env.OWNER_EMAIL.toLowerCase();
  }
  return true;
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = safeOrigin(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { headers: headers(origin) });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok:true, service:'ModelFabric API', inference: !!env.AI }, 200, origin);
    if (url.pathname !== '/chat' || request.method !== 'POST') return json({ error:'Not found' },404,origin);
    try {
      if (!await verifyUser(request, env)) return json({ error:'Sign in to use ModelFabric.' },401,origin);
      const body = await request.json() as { messages?: Msg[]; mode?: string; };
      const messages = Array.isArray(body.messages) ? body.messages.slice(-16) : [];
      if (!messages.length || messages[messages.length-1].role !== 'user') return json({ error:'A user message is required.' },400,origin);
      const total = messages.reduce((n,m)=>n + (typeof m.content === 'string' ? m.content.length : 0),0);
      if (total > 24000) return json({ error:'This conversation is too large for one request. Start a new chat or shorten the context.' },413,origin);
      const system: Msg = { role:'system', content:'You are ModelFabric, a careful, capable personal AI assistant. Be accurate, structured, and explicit about uncertainty. Do not claim to have browsed or used tools unless the request actually supplied tool results. When asked to create a document or presentation, produce a clear, well-structured Markdown source that can be exported. Never invent citations.' };
      const model = env.DEFAULT_MODEL || '@cf/meta/llama-3.1-8b-instruct';
      const result = await env.AI.run(model, { messages:[system,...messages], max_tokens:1800, temperature:0.35 }) as { response?:string };
      const answer = result?.response?.trim();
      if (!answer) return json({ error:'The model returned an empty response. Please retry.' },502,origin);
      return json({ answer, model, mode:'single', usage_note:'Free-tier inference is quota-limited.' },200,origin);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown inference error';
      const quota = /limit|quota|exceed|neurons|billing/i.test(message);
      return json({ error: quota ? 'The free AI allowance may be exhausted. Try again after the provider quota resets.' : 'AI request failed. Please retry in a moment.', detail: message.slice(0,240) },quota?429:502,origin);
    }
  }
};