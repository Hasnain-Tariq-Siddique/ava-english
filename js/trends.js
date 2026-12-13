// Trending now: what interviewers in a field ask about at the moment (new tools, practices, rules, news).
// First a web search (Groq browser search); if that is not available, the AI's own knowledge, clearly marked
// as not checked on the web. Kept on the phone and refreshed every two weeks.
import { safeTag } from './check.js';
import { today } from './store.js';

export const TREND_DAYS = 14;
const MO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const clean = v => String(v || '').replace(/[<>]/g, '').replace(/[.,;:!?"“”]/g, '').trim().slice(0, 70);
const safeUrl = u => { try { const x = new URL(String(u)); return x.protocol === 'https:' ? x.href.slice(0, 300) : ''; } catch { return ''; } };

export async function trendingTopics(api, { field, goal = 'interview', level = 'B1', now = new Date() }) {
  const when = `${MO[now.getMonth()]} ${now.getFullYear()}`;
  const ask = goal === 'interview' ? 'job interviews' : 'job interviews and daily work';
  const shape = `Return JSON only: {"trends":[{"title":"short topic name, no punctuation","why":"one sentence: why interviewers ask about it now","q":"one realistic interview question about it, in simple English for a ${level} learner"}],"sources":[{"title":"page title","url":"https url"}]} with 8 to 10 trends, newest and most asked first.`;
  const user = `Job: <field>${safeTag(field)}</field>\nToday: ${when}`;
  let j, searched = false;
  try {
    j = await api.searchJson([
      { role: 'system', content: `Search the web for what is asked in ${ask} for this job right now, in ${when}. Look for recent interview question lists, hiring guides and news about new tools, practices, threats, rules and skills in this field. Only include things that are current. ${shape}` },
      { role: 'user', content: user }]);
    searched = !!j.searched;
  } catch {
    j = await api.chatJson([
      { role: 'system', content: `List the topics that are most asked in ${ask} for this job in recent years, focusing on the newest tools, practices and skills you know of. ${shape} Leave sources empty.` },
      { role: 'user', content: user }], { temperature: 0.3, maxTokens: 2500 });
  }
  const topics = (j.trends || []).map(t => ({ title: clean(t.title), q: String(t.q || '').replace(/[<>]/g, '').trim().slice(0, 300), why: String(t.why || '').replace(/[<>]/g, '').trim().slice(0, 200), trend: true }))
    .filter(t => t.title && t.q).slice(0, 10);
  if (topics.length < 3) throw new Error('Could not find trending topics right now. Please try again later.');
  const src = [...(j.found || []), ...(searched ? j.sources || [] : [])].map(s => ({ title: String(s.title || '').replace(/[<>]/g, '').slice(0, 90), url: safeUrl(s.url) })).filter(s => s.url);
  const sources = [...new Map(src.map(s => [s.url, s])).values()].slice(0, 6);
  return { at: today(), when, searched: searched && sources.length > 0, topics, sources };
}

export function trendStage(t) {
  return { id: 'trend', title: 'Trending now', trend: { at: t.at, when: t.when, searched: t.searched, sources: t.sources },
    goal: `Answer the questions interviewers ask about what is new in your field in ${t.when}.`,
    why: t.searched ? `Found with a web search in ${t.when}.` : 'From Ava\'s own knowledge. Not checked on the web.',
    know: t.topics.map(x => x.why).filter(Boolean).slice(0, 5), topics: t.topics };
}
// put the trending step in a job plan (before the last step), or update it; progress on it stays
export function withTrends(rm, t) {
  const st = trendStage(t), i = rm.stages.findIndex(s => s.id === 'trend');
  const stages = [...rm.stages];
  if (i >= 0) stages[i] = st; else stages.splice(Math.max(1, stages.length - 1), 0, st);
  return { ...rm, stages };
}
export const trendField = rm => rm?.app?.role || rm?.job?.field || '';
export const trendOld = rm => { const t = rm?.stages?.find(s => s.id === 'trend')?.trend; return !t || (Date.now() - new Date(t.at + 'T12:00:00')) / 864e5 >= TREND_DAYS; };
