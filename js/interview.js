// AI interview preparation from a real application: the job description (JD) and the exact CV the learner sent.
// The AI reads both, finds what this interview will test (and where the CV is weak for this job)
// and builds a personal step by step plan. The plan then runs like every other plan:
// learn (with "explain more simply" when a topic is not clear), practise with an interviewer who knows the CV, pass the check.
import { escapeHtml as esc, safeTag } from './check.js';
import { LANGS, langOf } from './langs.js';
import { fileText } from './docread.js';
import * as rmap from './roadmap.js';

const $ = id => document.getElementById(id);
const clean = v => String(v || '').replace(/[.,;:!?"“”]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
const list = (v, n) => (Array.isArray(v) ? v : []).map(x => String(x || '').trim()).filter(Boolean).slice(0, n);

export async function analyzeApplication(api, { jd, cv, role = '', company = '', level = 'B1', lang = 'English', model }) {
  const j = await api.chatJson([
    { role: 'system', content: `You are an expert interview coach and hiring manager. Read the job description and the candidate's CV. Work out exactly what this interview will test: the key requirements of the job, which of them the CV shows well, and the gaps (requirements the CV does not show, or shows weakly). Then design a personal interview preparation roadmap for this candidate, a learner of spoken ${lang} at level ${level}.
Order of steps: introduce yourself using this CV for this job; walk through the CV (each important job or project, results); then one step for each main requirement or skill area of the job description (real technical or role questions, put the gap areas early so there is time to learn); behaviour questions with STAR based on the competencies the job asks for; tough questions about the gaps and the CV (career breaks, missing skills, why this move); why this company and this role; salary and the candidate's questions with a full mock interview.
Return JSON only: {"role":"job title","company":"company name or empty","summary":"two sentences on what this job needs and how the CV fits","strong":["up to 5 CV strengths for this job"],"gaps":["up to 5 gaps or weak points for this job"],"stages":[{"title":"short step title, no punctuation","goal":"what the candidate can do after this step, one sentence","why":"why this step matters for this job, quoting the JD or CV briefly","gap":true or false,"know":["3 to 6 key facts, concepts or points a strong answer must contain, correct and specific"],"topics":[{"title":"short topic title, no punctuation","q":"a real question this interviewer is likely to ask, using details from the JD or CV"}]}]} with 9 to 13 stages and 4 or 5 topics each.` },
    { role: 'user', content: `Role (may be empty): ${safeTag(role)}\nCompany (may be empty): ${safeTag(company)}\n<jd>${safeTag(jd.slice(0, 7000))}</jd>\n<cv>${safeTag(cv.slice(0, 7000))}</cv>` }],
  { model, temperature: 0.4, maxTokens: 8000 });
  const stages = (j.stages || []).map((s, i) => ({
    id: 's' + i, title: clean(s.title), goal: String(s.goal || '').trim(), why: String(s.why || '').trim(), gap: !!s.gap,
    know: list(s.know, 6),
    topics: (s.topics || []).map(t => ({ title: clean(t.title), q: String(t.q || '').trim() })).filter(t => t.title && t.q).slice(0, 6),
  })).filter(s => s.title && s.topics.length).slice(0, 14);
  if (stages.length < 3) throw new Error('Could not make your plan right now. Please try again.');
  const r = clean(j.role) || clean(role) || 'This job', c = clean(j.company) || clean(company);
  return {
    id: 'app|' + Date.now().toString(36), title: c ? `${r} at ${c}` : `${r} interview`, icon: '📄',
    intro: String(j.summary || ''), job: { field: r, goal: 'interview', exp: 'mid' },
    app: { role: r, company: c, strong: list(j.strong, 5), gaps: list(j.gaps, 5), jd: jd.slice(0, 3000), cv: cv.slice(0, 3000), at: new Date().toISOString() },
    stages,
  };
}

function view(ctx, html) { ctx.view.innerHTML = html; window.scrollTo(0, 0); }

// the import screen: role and company, then the JD and the CV (paste or open a file)
export function importApplication(ctx, backTo, onDone) {
  const st = ctx.store, d = (st.s.appDraft ||= { role: '', company: '', jd: '', cv: st.s.lastCv || '' });
  const box = (id, title, hint) => `<div class="card form docbox"><div class="row"><b class="grow">${title}</b><label class="btn small" style="margin:0">Open file<input type="file" id="${id}f" accept=".txt,.md,.pdf,.docx,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden></label></div>
      <p class="muted small" style="margin:6px 0 10px">${hint}</p><textarea id="${id}" rows="7" placeholder="Paste the text here">${esc(d[id])}</textarea><p class="muted small" id="${id}n" style="margin:6px 0 0"></p></div>`;
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">AI interview preparation</div><h1>Import JD and CV</h1>
    <p class="lead">Add the job description and the exact CV you sent for this job. Ava reads both and builds your personal interview plan.</p>
    <div class="card form"><label for="role">Job title</label><input id="role" value="${esc(d.role)}" placeholder="For example Cloud Engineer">
      <label for="company">Company</label><input id="company" value="${esc(d.company)}" placeholder="Optional"></div>
    ${box('jd', 'Job description', 'Copy it from the job post, or open the file. PDF Word and text files work.')}
    ${box('cv', 'Your CV for this job', 'Use the same CV you sent. Ava remembers it for your next application.')}
    <p class="muted small">Your JD and CV stay on this phone. They are sent to your AI service only to make your plan.</p>
    <button class="btn primary big" id="go">Make my interview plan</button><p class="muted center small" id="status"></p>`);
  $('bk').onclick = backTo;
  const keep = () => { d.role = $('role').value.trim(); d.company = $('company').value.trim(); d.jd = $('jd').value; d.cv = $('cv').value; st.save(); };
  const count = id => { const w = ($(id).value.match(/\S+/g) || []).length; $(id + 'n').textContent = w ? `${w} words` : ''; };
  ['role', 'company'].forEach(id => ($(id).onchange = keep));
  ['jd', 'cv'].forEach(id => {
    $(id).oninput = () => count(id); $(id).onchange = keep; count(id);
    $(id + 'f').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      $(id + 'n').textContent = 'Reading the file…';
      try { $(id).value = await fileText(f); keep(); count(id); ctx.toast('File read. Check the text below.', 2500); }
      catch (err) { $(id + 'n').textContent = err.message; }
      e.target.value = '';
    };
  });
  $('go').onclick = async () => {
    keep();
    const words = t => (t.match(/\S+/g) || []).length;
    if (words(d.jd) < 40) return ctx.toast('Add the full job description first', 3500);
    if (words(d.cv) < 60) return ctx.toast('Add your full CV first', 3500);
    let api; try { api = ctx.api(); } catch (e) { return ctx.toast(e.message, 4000); }
    $('go').disabled = true; $('status').textContent = 'Reading your JD and CV and building your plan. This takes about 20 seconds…';
    try {
      const rm = await analyzeApplication(api, { jd: d.jd, cv: d.cv, role: d.role, company: d.company, level: st.level(), lang: LANGS[langOf(st.s)].name, model: ctx.S().chatModel });
      st.s.lastCv = d.cv; delete st.s.appDraft;
      rmap.saveRoadmap(st, rm);
      onDone(rm);
    } catch (e) {
      if (!$('go')) return;
      $('go').disabled = false; $('status').textContent = e.message || 'Something went wrong. Please try again.';
    }
  };
}

// what the AI found: shown on top of an application plan
export function appSummary(rm) {
  const a = rm.app; if (!a) return '';
  return `<div class="card appsum"><div class="grid2x">
      <div><div class="lbl2">Your strengths for this job</div>${a.strong.length ? `<ul>${a.strong.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="muted small">None found</p>'}</div>
      <div><div class="lbl2">Prepare these gaps</div>${a.gaps.length ? `<ul>${a.gaps.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="muted small">No big gaps found</p>'}</div></div></div>`;
}
