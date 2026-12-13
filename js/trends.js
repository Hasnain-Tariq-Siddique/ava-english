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
  const shape = `Return JSON only: {"trends":[{"title":"short skill or concept name, no punctuation","from":"jd or news","concept":"2 or 3 short sentences in simple English for a ${level} learner that explain this concept so the learner can explain it in an interview","why":"one sentence: how often current job descriptions ask for it, or why interviewers ask about it now","q":"one realistic interview question about it, in simple English"}],"sources":[{"title":"page title","url":"https url"}]} with 10 to 12 items: first the skills tools and concepts that current job descriptions for this job ask for most (from jd), then what is new in the field that interviewers ask about (from news). Most asked first.`;
  const user = `Job: <field>${safeTag(field)}</field>\nToday: ${when}`;
  let j, searched = false;
  try {
    j = await api.searchJson([
      { role: 'system', content: `Search the web for current job descriptions for this job title, posted in the last months up to ${when}, on job sites and company career pages. Find the skills, tools and concepts they ask for most often. Then search recent interview question lists and news for what is asked in ${ask} for this job now: new tools, practices, threats, rules and skills. Only include things that are current. ${shape}` },
      { role: 'user', content: user }]);
    searched = !!j.searched;
  } catch {
    j = await api.chatJson([
      { role: 'system', content: `List the skills tools and concepts that job descriptions for this job ask for most, and the topics most asked in ${ask} for this job, focusing on the newest ones you know of. ${shape} Leave sources empty.` },
      { role: 'user', content: user }], { temperature: 0.3, maxTokens: 2500 });
  }
  const topics = (j.trends || []).map(t => ({ title: clean(t.title), q: String(t.q || '').replace(/[<>]/g, '').trim().slice(0, 300), why: String(t.why || '').replace(/[<>]/g, '').trim().slice(0, 200), concept: String(t.concept || '').replace(/[<>]/g, '').trim().slice(0, 500), from: t.from === 'news' ? 'news' : 'jd', trend: true }))
    .filter(t => t.title && t.q).slice(0, 12);
  if (topics.length < 3) throw new Error('Could not find trending topics right now. Please try again later.');
  const src = [...(j.found || []), ...(searched ? j.sources || [] : [])].map(s => ({ title: String(s.title || '').replace(/[<>]/g, '').slice(0, 90), url: safeUrl(s.url) })).filter(s => s.url);
  const sources = [...new Map(src.map(s => [s.url, s])).values()].slice(0, 6);
  return { at: today(), when, searched: searched && sources.length > 0, topics, sources };
}

export function trendStage(t) {
  return { id: 'trend', title: 'Skills in job posts now', trend: { at: t.at, when: t.when, searched: t.searched, sources: t.sources },
    goal: `Learn and explain the skills and concepts that job descriptions ask for in ${t.when}, and what is new in your field.`,
    why: t.searched ? `Found in current job posts and pages on the web in ${t.when}.` : 'From Ava\'s own knowledge. Not checked on the web.',
    know: t.topics.map(x => x.why).filter(Boolean).slice(0, 5), topics: t.topics };
}
// put the trending step in a job plan (third, after the introduction steps), or update it; progress on it stays
export function withTrends(rm, t) {
  const st = trendStage(t), i = rm.stages.findIndex(s => s.id === 'trend');
  const stages = [...rm.stages];
  if (i >= 0) stages[i] = st; else stages.splice(Math.min(2, Math.max(1, stages.length - 1)), 0, st);   // early: the concepts are learned first, then used in the later steps
  return { ...rm, stages };
}
export const trendField = rm => rm?.app?.role || rm?.job?.field || '';
export const trendOld = rm => { const t = rm?.stages?.find(s => s.id === 'trend')?.trend; return !t || (Date.now() - new Date(t.at + 'T12:00:00')) / 864e5 >= TREND_DAYS; };
