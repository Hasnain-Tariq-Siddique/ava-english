// Roadmaps: every kind of speaking has a clear path of steps. Each step has three parts:
//   1 Learn     a short lesson made for this step (key ideas, phrases, a model answer, mistakes to avoid)
//   2 Practise  real talks with Ava on the step's topics
//   3 Check     one spoken answer, scored; below the pass mark Ava teaches what was missing and the step stays open
// The next step opens only when the check is passed, so nobody moves on without the knowledge they need.
import { escapeHtml as esc, safeTag } from './check.js';
import { celebrate } from './celebrate.js';
import { track, trackScenario } from './comms.js';
import { LANGS, langOf, meanLang } from './langs.js';
import { openLink } from './native.js';
import { langPath, isLangPath, levelUpAfter, LV_NAME } from './langpath.js';
import { GOALS, EXPS } from './career.js';
import { packPlan } from './rolepacks.js';
import { appSummary } from './interview.js';
import { today } from './store.js';
import { rmPlanCard, bindRmPlanCard, rmPlanOf } from './rmplan.js';
import { trendingTopics, withTrends, trendField, trendOld } from './trends.js';
import { PRO_PACK } from './propack.js';
import { asPhrase, showMeaning, addPhrases, sayDrill, chunks, patternDrill } from './phrases.js';
import { ownAnswerView } from './myanswers.js';

const $ = id => document.getElementById(id);
export const PASS = 70;

// ---------------------------------------------------------------- the roadmaps
const T = (title, q) => ({ title, q });
const step = (title, goal, topics) => ({ title, goal, topics });
const fromTrack = (id, picks) => { const t = track(id); return picks.map(i => t.scenarios[i]).filter(Boolean).map(sc => ({ ...trackScenario(t, sc), title: sc.title })); };
const scStep = sc => step(sc.title, sc.goal, [sc]);

const STATIC = {
  // works for every role and every workplace: office, hospital, bank, shop, factory, school, IT, remote teams
  pro: { title: 'Professional English', icon: '💼', intro: 'Clear and polite English for any job in any workplace. From your first introduction to a full workday.', stages: [
    step('Introduce yourself at work', 'Say who you are, your role and what you do in a clear and confident way.', [T('Your first day at work', 'It is your first day. Introduce yourself to your new team.'), T('Your role', 'What is your role and what do you do every day?'), T('Your background', 'Tell me about your education and your experience so far.')]),
    step('Small talk with colleagues', 'Start and keep short friendly talks before meetings and at breaks.', [T('Before a meeting', 'We are waiting for the meeting to start. How was your weekend?'), T('Lunch break', 'Let us talk at lunch. How long have you worked here?'), T('A new colleague', 'A new colleague joins your team. Welcome them and help them feel at home.')]),
    step('Asking and clarifying', 'Ask for help, ask people to repeat and check that you understood.', [T('You did not understand', 'Your manager gave you a task quickly and you did not understand all of it. What do you say?'), T('Asking for help', 'You are stuck on a task. Ask a colleague for help politely.'), T('Checking the details', 'Repeat back the task in your own words to check you understood it.')]),
    step('Phone and video calls', 'Open a call, speak clearly, handle a bad line and close the call.', [T('Answering a call', 'Answer a work call, ask who is calling and take a message.'), T('A video call', 'Start a video call with a team from another city and check everyone can hear you.'), T('A bad connection', 'The line is bad and you cannot hear well. What do you say?')]),
    step('Updates and reports', 'Say what you did, what you are doing next and what is blocking you.', [T('Daily update', 'Give your daily update: what you did yesterday, what you will do today and any problems.'), T('Weekly report', 'Tell your manager how this week went and what you finished.'), T('A delay', 'Your work will be late. Tell your manager why and what you will do.')]),
    step('Meetings', 'Share an idea, agree and disagree politely and summarise the decision.', [T('Share an idea', 'In a meeting, suggest an idea to make the work faster.'), T('Polite disagreement', 'A colleague suggests a plan you think will not work. Disagree politely and give a reason.'), T('Sum up', 'At the end of the meeting, sum up what the team decided and who does what.')]),
    step('Explaining problems and solutions', 'Explain a problem simply, what caused it and how to fix it.', [T('Something went wrong', 'Something went wrong at work today. Explain what happened.'), T('Your solution', 'Explain your solution and why it is the best choice.'), T('Explain it simply', 'Explain a part of your work to someone who is not an expert.')]),
    step('Customers and clients', 'Greet, understand what they need, handle a complaint and follow up.', [T('Helping a customer', 'A customer needs help. Greet them and find out what they need.'), T('A complaint', 'A client is angry about a mistake. Calm them and offer a solution.'), T('Saying no politely', 'A client asks for something you cannot do. Say no politely and offer another option.')]),
    step('Feedback and difficult talks', 'Give and take feedback and talk about hard topics calmly.', [T('Getting feedback', 'Your manager says your report had mistakes. Respond in a professional way.'), T('Giving feedback', 'Give helpful feedback to a colleague about their work.'), T('Asking for something', 'Ask your manager for a day off, more training or a raise.')]),
    step('Presenting your work', 'Present a short update with a clear start, middle and end, and take questions.', [T('A short presentation', 'Present the results of your work this month in two minutes.'), T('Questions from the audience', 'Someone asks a hard question after your talk. Answer it calmly.'), T('Persuading', 'Convince your team to try a new way of working.')]),
    step('Job interviews and career talks', 'Talk about yourself, your strengths and your goals for any job.', [T('Tell me about yourself', 'Tell me about yourself and why you want this job.'), T('Strengths and weaknesses', 'What are your strengths and one weakness you are working on?'), T('A challenge at work', 'Tell me about a difficult situation at work and how you handled it.')]),
    step('A full workday', 'Use everything together in one realistic workday.', [T('Morning', 'Start your day: greet the team, give your update and plan your tasks.'), T('Afternoon problem', 'A problem comes up in the afternoon. Explain it, ask for help and agree on a fix.'), T('End of day', 'Write and say your end of day update to your manager.')]),
  ] },
  daily: { title: 'Daily conversation', icon: '💬', intro: 'From introducing yourself to sharing opinions with confidence.', stages: [
    step('Introduce yourself', 'Say who you are, where you are from and what you do.', [T('About me', 'Tell me about yourself. Where are you from and what do you do?'), T('My family', 'Tell me about your family. Who do you live with?'), T('My home town', 'What is your home town like?')]),
    step('Your day and routine', 'Describe your normal day and your week clearly.', [T('A normal day', 'What does a normal day look like for you?'), T('Weekends', 'What do you usually do at the weekend?'), T('Food', 'What do you usually eat in a day?')]),
    step('Likes and free time', 'Talk about what you enjoy and give reasons.', [T('Hobbies', 'What do you like to do in your free time?'), T('Music and films', 'What kind of music or films do you like and why?'), T('Sport', 'Do you play or watch any sport?')]),
    step('Stories about the past', 'Tell a short story in the past tense with details.', [T('Last weekend', 'What did you do last weekend?'), T('A great day', 'Tell me about a really good day you had.'), T('A problem you solved', 'Tell me about a problem you had and how you solved it.')]),
    step('Plans and dreams', 'Talk about the future and your goals.', [T('Next year', 'What are your plans for next year?'), T('Dream job', 'What is your dream job and why?'), T('A place to visit', 'Which country would you like to visit and why?')]),
    step('Opinions and discussion', 'Give an opinion with reasons and react to other views.', [T('Phones', 'Do people use their phones too much? What do you think?'), T('City or village', 'Is it better to live in a city or a village?'), T('Online learning', 'Is online learning as good as a classroom?')]),
  ] },
  exams: { title: 'Exams and study', icon: '🎓', intro: 'Prepare step by step for IELTS speaking and a university viva.', stages: [
    step('IELTS part 1', 'Answer short questions about yourself with full answers and a reason.', [T('Work or study', 'Do you work or are you a student?'), T('Home', 'Tell me about the place where you live.'), T('Free time', 'What do you like doing in your free time?')]),
    step('IELTS part 2', 'Speak for two minutes about a topic with a clear structure.', [T('A person you admire', 'Describe a person you admire. Who is it and why do you admire them?'), T('A memorable trip', 'Describe a trip you remember well.'), T('A skill you learned', 'Describe a skill you learned and how you learned it.')]),
    step('IELTS part 3', 'Discuss bigger ideas with reasons examples and comparisons.', [T('Technology', 'How has technology changed the way people work?'), T('Education', 'Should university be free for everyone?'), T('Cities', 'What problems do big cities face today?')]),
    step('University viva', 'Explain your work clearly and defend your choices.', [T('Your project', 'Please tell us about your project and why you chose it.'), T('Your method', 'Why did you choose this method and not another one?'), T('Limits', 'What are the weak points of your work?')]),
  ] },
};
// situations from the work and life tracks: one real situation per step
const TRACKED = {
  business: { title: 'Business and sales', icon: '🤝', intro: 'From first small talk with a client to closing the deal.', build: () => [
    ...fromTrack('social', [0]), ...fromTrack('sales', [1, 2]), ...fromTrack('service', [0]), ...fromTrack('sales', [3]), ...fromTrack('nego', [2]), ...fromTrack('sales', [4, 5])] },
  present: { title: 'Presentations and meetings', icon: '📊', intro: 'Open strong, explain clearly, handle questions and lead meetings.', build: () => [
    ...fromTrack('present', [0, 1]), ...fromTrack('meet', [0, 1]), ...fromTrack('present', [2, 3]), ...fromTrack('meet', [2]), ...fromTrack('present', [4])] },
  travel: { title: 'Travel and abroad', icon: '✈️', intro: 'Every situation of a trip or a new life in another country.', build: () => [
    ...fromTrack('hotel', [2, 0, 1, 3]), ...fromTrack('social', [2]), ...fromTrack('needs', [2, 5])] },
  social: { title: 'Friends and social life', icon: '🎉', intro: 'Start conversations keep them going and make friends.', build: () => [
    ...fromTrack('social', [1, 2, 0]), ...fromTrack('meet', [3]), ...fromTrack('social', [3])] },
  health: { title: 'Doctor and daily needs', icon: '🩺', intro: 'Doctor bank shops landlord school and offices.', build: () => fromTrack('needs', [0, 1, 2, 3, 4, 5, 6, 7]) },
};

export function builtIn(id) {
  if (isLangPath(id)) return langPath(id.slice(5));
  if (STATIC[id]) return { id, ...STATIC[id], stages: STATIC[id].stages.map((s, i) => ({ id: 's' + i, ...s, ...(id === 'pro' ? PRO_PACK[i] : {}) })) };
  const t = TRACKED[id];
  if (!t) return null;
  return { id, title: t.title, icon: t.icon, intro: t.intro, stages: t.build().map((sc, i) => ({ id: 's' + i, ...scStep(sc) })) };
}
export const BUILT_IN = [...Object.keys(STATIC), ...Object.keys(TRACKED)];

// a job roadmap from the job title, goal and experience (made by the AI once, then kept on the phone)
export function jobPlanId(field, goal, exp) { return `job2|${String(field).toLowerCase()}|${goal}|${exp}`; }
export async function makeJobRoadmap(api, opts) {
  const rm = await buildJobRoadmap(api, opts);
  if (!api || !['interview', 'role'].includes(rm.job?.goal)) return rm;
  try { return withTrends(rm, await trendingTopics(api, { field: opts.field, goal: rm.job.goal, level: opts.level })); } catch { return rm; }   // trends are a bonus: the plan works without them
}
export async function buildJobRoadmap(api, { field, goal = 'interview', exp = 'mid', level, lang = 'English', model }) {
  const g = GOALS.find(x => x.id === goal) || GOALS.find(x => x.id === 'interview'), x = EXPS.find(e => e.id === exp) || EXPS[1];
  const base = { id: jobPlanId(field, goal, exp), title: `${g.title} for ${field}`, icon: g.icon, job: { field, goal, exp } };
  const pack = packPlan(field, goal);
  if (pack) return { ...base, ...pack };          // a full built-in plan: works at once, even without a key
  if (!api) { if (goal === 'role') return { ...base, ...roleFallback(field) }; throw new Error('This needs your free key. Add it in Me.'); }
  const shape = goal === 'role'
    ? 'Make 10 to 12 steps in this order and make every step specific to this exact job and its real daily work: introduce yourself and your role; explain what your team does and your daily work; the key words of this field explained simply to non experts; then 4 to 6 steps for the most important real work situations of this exact job (for example for a cloud security engineer: an incident call, explaining a security risk to a manager, a security review with developers, an audit or compliance talk); stand ups meetings and status updates; clients or stakeholders and difficult conversations; then an interview for this role; end with a full realistic workday practice.'
    : goal === 'interview'
    ? 'Use this order and adapt every step to the job: introduce yourself; your experience projects and results; then 4 to 6 separate knowledge steps, each covering one real area of knowledge or skill this job is tested on in interviews, with real technical or role questions; behaviour questions with the STAR method; difficult situations and problem solving; salary and your questions with a full mock interview.'
    : 'Go from the easiest and most common situations of this goal to the hardest ones, ending with a full realistic practice.';
  const j = await api.chatJson([
    { role: 'system', content: `You design a complete speaking preparation roadmap for an adult learning spoken ${lang}. ${shape} Return JSON only: {"intro":"one sentence","stages":[{"title":"short step title, no punctuation","goal":"what the learner can do after this step, one sentence","know":["3 to 5 key facts or ideas a strong answer in this step must contain, one short correct sentence each"],"topics":[{"title":"short topic title, no punctuation","q":"a real question an interviewer or partner asks, natural and spoken"}]}]} with 10 to 12 stages and exactly 5 topics each, specific to this job and its real daily work.` },
    { role: 'user', content: `Job title: <field>${safeTag(field)}</field>\nGoal: ${g.title}, which means ${g.focus}\nExperience: ${x.text}\nLearner level: ${level}` }],
  { model, temperature: 0.5, maxTokens: 7000 });
  const clean = v => String(v || '').replace(/[.,;:!?"“”]/g, '').trim().slice(0, 60);
  const stages = (j.stages || []).map((s, i) => ({ id: 's' + i, title: clean(s.title), goal: String(s.goal || '').trim(),
    know: (s.know || []).map(String).filter(Boolean).slice(0, 6),
    topics: (s.topics || []).map(t => ({ title: clean(t.title), q: String(t.q || '').trim() })).filter(t => t.title && t.q).slice(0, 6) }))
    .filter(s => s.title && s.topics.length).slice(0, 14);
  if (stages.length < 3) throw new Error('Could not make your plan right now. Please try again.');
  return { ...base, intro: String(j.intro || ''), stages };
}

// more questions for one step, as many as the learner wants (kept on the phone)
// Professional English for any job without a key: the same structure with the job's name in every question
export function roleFallback(field) {
  const f = field;
  const S = (title, goal, qs) => ({ title, goal, topics: qs.map(([t, q]) => ({ title: t, q })) });
  const stages = [
    S('Introduce yourself and your role', `Say who you are and what you do as a ${f} in one clear minute.`, [['Who you are', `Introduce yourself as a ${f}. What do you do and where?`], ['Your path', `How did you become a ${f}?`], ['What you like', `What do you enjoy most about working as a ${f}?`]]),
    S('Your daily work', `Describe a normal working day as a ${f}.`, [['A normal day', `Walk me through a normal working day for you as a ${f}.`], ['Your tools', 'Which tools or systems do you use every day, and what for?'], ['Your team', 'Who do you work with, and how do you work together?']]),
    S('Explain your field simply', `Explain the main ideas of ${f} work to someone who is not an expert.`, [['The main idea', `Explain to a friend what a ${f} actually does.`], ['A key word', 'Choose one important word or idea from your field and explain it simply with an example.'], ['Why it matters', 'Why does your work matter to the company and its customers?']]),
    S('Stand ups and updates', 'Give a short clear update: done, doing next, blockers.', [['Daily stand up', 'Give your stand up update: what you did yesterday, what you do today, any blockers.'], ['Weekly update', 'Tell your manager what you finished this week and what is next.'], ['A delay', 'A task is late. Explain why and when it will be done.']]),
    S('Problems and incidents', 'Report a problem, its impact and the next steps calmly.', [['Something broke', `Something important went wrong in your work as a ${f}. Report what happened.`], ['Impact and fix', 'Explain who is affected, how serious it is, and what you are doing to fix it.'], ['After the problem', 'Explain what caused the problem and how to stop it happening again.']]),
    S('Meetings and ideas', 'Share an idea, agree and disagree politely in a meeting.', [['Share an idea', 'In a team meeting, suggest a better way to do part of your work.'], ['Disagree politely', 'A colleague suggests a plan you think is risky. Disagree politely and give a reason.'], ['Ask good questions', 'In a meeting about a new project, ask three useful questions.']]),
    S('Clients and stakeholders', 'Talk clearly with clients, managers and other teams.', [['Explain to a manager', 'Explain a technical choice to a manager who cares about time and cost.'], ['An unhappy client', 'A client is unhappy with your work. Listen, calm them and agree next steps.'], ['Say no politely', 'Someone asks for something you cannot do this week. Say no and offer another option.']]),
    S('Interview for this role', `Answer common interview questions for a ${f} job with real examples.`, [['Tell me about yourself', `Tell me about yourself and why you want this ${f} role.`], ['A hard project', 'Tell me about a difficult project or problem and how you solved it.'], ['Your strengths', `What makes you a strong ${f}? Give an example.`]]),
    S('A full workday', `Handle a full realistic workday as a ${f} in English.`, [['Morning', 'Start your day: greet the team, give your update and plan your day.'], ['Midday', 'A problem comes up. Ask for help and explain it clearly.'], ['End of day', 'Write a short spoken summary of your day for your manager.']]),
  ];
  return { intro: `Professional English for ${f}: from introducing your role to a full workday, step by step.`, stages: stages.map((s, i) => ({ id: 's' + i, ...s })) };
}
export function stageTopics(st, rm, stage) { return [...stage.topics, ...((st.s.rmExtra || {})[rm.id + '|' + stage.id] || [])]; }
export async function moreTopics(api, st, rm, stage, { level, lang = 'English', model } = {}) {
  const have = stageTopics(st, rm, stage);
  const j = await api.chatJson([
    { role: 'system', content: `You write more interview and speaking questions for one step of a preparation plan for a learner of spoken ${lang}. Return JSON only: {"topics":[{"title":"short topic title, no punctuation","q":"a real question, natural and spoken"}]} with exactly 6 new questions. They must be different from the ones the learner already has, realistic and go a little deeper.` },
    { role: 'user', content: `Plan: ${rm.title}${rm.job ? `\nJob: ${safeTag(rm.job.field)}` : ''}\nStep: ${stage.title}\nStep goal: ${stage.goal}\nLearner level: ${level}\nAlready has: ${have.map(t => t.title).join('; ').slice(0, 1500)}` }],
  { model, temperature: 0.8, maxTokens: 1200 });
  const seen = new Set(have.map(t => t.title.toLowerCase()));
  const add = (j.topics || []).map(t => ({ title: String(t.title || '').replace(/[.,;:!?"“”]/g, '').trim().slice(0, 60), q: String(t.q || '').trim() }))
    .filter(t => t.title && t.q && !seen.has(t.title.toLowerCase()));
  if (!add.length) throw new Error('Could not find new questions right now. Please try again.');
  const all = (st.s.rmExtra ||= {}), k = rm.id + '|' + stage.id;
  all[k] = [...(all[k] || []), ...add].slice(-200);
  st.save();
  return add.length;
}

// your own topics: one per line, "Title: question" or just a title
export function parseTopics(text) {
  const out = [], seen = new Set();
  for (let line of String(text || '').split(/\r?\n/)) {
    line = line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim();
    if (line.length < 2) continue;
    let [title, ...rest] = line.split(/\s*[:|\t]\s*/);
    let q = rest.join(' ').trim();
    title = title.replace(/[.,;!?"“”]/g, '').trim().slice(0, 60);
    if (!title || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    if (!q) q = /\?$/.test(line) ? line : `Let us talk about ${title.toLowerCase()}. What can you tell me about it?`;
    out.push({ title, q });
    if (out.length >= 300) break;
  }
  return out;
}
export function topicsRoadmap(name, topics) {
  const per = 3, stages = [];
  for (let i = 0; i < topics.length; i += per) {
    const part = topics.slice(i, i + per);
    stages.push({ id: 's' + stages.length, title: part[0].title, goal: `Speak with confidence about ${part.map(t => t.title.toLowerCase()).join(' and ')}.`, topics: part });
  }
  return { id: 'mine|' + Date.now().toString(36), title: name || 'My topics', icon: '📥', intro: 'Your own topics as a step by step plan.', mine: true, stages };
}

// ---------------------------------------------------------------- progress on the phone
function prog(st, rm) { const all = (st.s.rmProgress ||= {}); return (all[rm.id] ||= {}); }
export function stageState(st, rm, i) {
  const p = prog(st, rm), s = rm.stages[i], me = p[s.id] || {};
  const open = i === 0 || s.id === 'trend' || !!p[rm.stages[i - 1].id]?.passed || !!me.passed;   // trending topics are open at any time
  return { ...me, open, talks: me.talks || 0 };
}
export function currentStage(st, rm) {
  const i = rm.stages.findIndex((s, k) => !stageState(st, rm, k).passed);
  return i < 0 ? rm.stages.length : i;
}
export function mark(st, ref, patch) {
  const rm = { id: ref.id }, p = prog(st, rm), cur = p[ref.stage] || {};
  p[ref.stage] = { ...cur, ...patch, talks: (cur.talks || 0) + (patch.talk ? 1 : 0) };
  // dates, for the day by day plan (done on time or late)
  const n = p[ref.stage], d = today();
  if (patch.learned && !cur.learnedAt) n.learnedAt = d;
  if (patch.passed && !cur.passedAt) n.passedAt = d;
  if (patch.talk) n.talkAt = [...(cur.talkAt || []), d].slice(-60);
  delete n.talk;
  st.save();
}
export function saveRoadmap(st, rm) {
  const list = (st.s.roadmaps ||= []);
  const i = list.findIndex(r => r.id === rm.id);
  if (i >= 0) list[i] = rm; else list.unshift(rm);
  st.s.roadmaps = list.slice(0, 20);
  st.s.rmActive = rm.id; st.save();
}
export function findRoadmap(st, id) { return builtIn(id) || (st.s.roadmaps || []).find(r => r.id === id) || null; }
export function nextStepLabel(st, rm) {
  const i = currentStage(st, rm);
  if (i >= rm.stages.length) return 'All steps done';
  const s = stageState(st, rm, i);
  return `Step ${i + 1} ${rm.stages[i].title}: ${!s.learned ? 'learn' : !s.talks ? 'practise' : 'take the check'}`;
}

// ---------------------------------------------------------------- AI: the lesson and the check
// the real application (job description and CV) behind a plan, for the AI
function appContext(rm, n = 1500) {
  const a = rm.app; if (!a) return '';
  return `\nThe learner applied for: ${safeTag(a.role)}${a.company ? ` at ${safeTag(a.company)}` : ''}\nJob description: <jd>${safeTag(a.jd.slice(0, n))}</jd>\nThe learner's CV: <cv>${safeTag(a.cv.slice(0, n))}</cv>\nWhen you write example answers use the real facts from this CV and never invent experience the CV does not show.`;
}
// a lesson straight from the built-in plan (no key needed)
export function packLesson(stage) {
  const own = stage.phrases?.length;   // a step with its own phrases (Professional English) is a work lesson, not an interview one
  return { points: stage.know.slice(0, 6), phrases: own ? stage.phrases.map(asPhrase) : ['In my experience', 'For example', 'The main reason is', 'The trade off is', 'What I would do first is', 'As a result'].map(asPhrase),
    model: { q: stage.topics[0]?.q || '', a: stage.model || '' },
    mistakes: own ? ['Long and difficult sentences. Short and clear is more professional.', 'Stopping when you forget a word. Say it in another way and keep going.']
      : ['Giving only a definition. Add a real example from your work.', 'Speaking too long. Answer the question first, then add details.'],
    check: stage.topics[0]?.q || `Tell me what you learned about ${stage.title.toLowerCase()}.` };
}
// the ready lesson is used for beginners to intermediate learners: tested phrases with their meaning, no waiting
// lessons are kept per language: the same plan in Spanish must not reuse the English lesson
const lkey = (st, rm, stage) => (langOf(st.s) === 'en' || isLangPath(rm.id) ? '' : langOf(st.s) + '|') + rm.id + '|' + stage.id;
function lessonPhrases(st, rm, stage) {
  const src = usePack(stage, st.level()) ? stage.phrases : ((st.s.rmLessons || {})[lkey(st, rm, stage)]?.phrases || []);
  return src.map(asPhrase).map(p => p.text).filter(Boolean).slice(0, 6);
}
const usePack = (stage, level) => !!stage.phrases?.length && stage.know?.length && ['A1', 'A2', 'B1'].includes(level);
async function lessonFor(ctx, rm, stage) {
  const st = ctx.store, key = lkey(st, rm, stage), cache = (st.s.rmLessons ||= {});
  if (usePack(stage, st.level()) && langOf(st.s) === 'en') return packLesson(stage);
  const en = langOf(st.s) === 'en', ml = en ? (showMeaning(st.level()) ? 'simple Roman Urdu' : '') : 'simple ' + meanLang(st.s);
  if (cache[key] && (en || cache[key].ml === ml)) return { ...cache[key], phrases: (cache[key].phrases || []).map(asPhrase) };   // another language: made again when the meaning language changes
  const lang = LANGS[langOf(st.s)].name, mean = !!ml;
  let api; try { api = ctx.api(); } catch (e) { if (stage.know?.length) return packLesson(stage); throw e; }
  const j = await api.chatJson([
    { role: 'system', content: `You are an expert speaking coach. Teach a learner of spoken ${lang} at level ${st.level()} what they need to know before they practise this step. Return JSON only: {"points":["3 to 6 key ideas or facts, one short correct sentence each"],"phrases":[{"text":"a full short sentence people really say in this situation","meaning":"${mean ? `its meaning in ${ml}` : 'empty'}"}] (exactly 6),"model":{"q":"a typical question for this step","a":"a strong model answer of 50 to 90 words at the learner level"},"mistakes":["2 common mistakes to avoid, one short sentence each"],"check":"one open question the learner must answer out loud to show they are ready"}. ${en ? `Write everything in ${lang}, except keep explanations simple.` : `Write the phrases, the model answer and the check question in ${lang}. Write the points and the mistakes in ${ml}, because the learner is still learning ${lang}. Also add "modelMean": the meaning of the model answer in ${ml}, and "checkMean": the meaning of the check question in ${ml}.`}` },
    { role: 'user', content: `Plan: ${rm.title}\nStep: ${stage.title}\nGoal of the step: ${stage.goal}${rm.job ? `\nJob: ${safeTag(rm.job.field)}` : ''}${stage.know?.length ? `\nThe key ideas must teach these facts correctly and simply: ${stage.know.join(' ')}` : ''}${stage.model ? `\nYou may base the model answer on: ${stage.model}` : ''}${appContext(rm)}` }],
  { model: ctx.S().chatModel, temperature: 0.4, maxTokens: 1600 });
  const L = { points: (j.points || []).map(String).slice(0, 6), phrases: (j.phrases || []).map(asPhrase).filter(p => p.text).slice(0, 8),
    model: { q: String(j.model?.q || stage.topics[0]?.q || ''), a: String(j.model?.a || '') }, mistakes: (j.mistakes || []).map(String).slice(0, 3),
    check: String(j.check || stage.topics[0]?.q || `Tell me what you learned about ${stage.title.toLowerCase()}.`),
    checkMean: en ? '' : String(j.checkMean || ''), ml };
  if (!en) L.model.mean = String(j.modelMean || '');
  if (!L.points.length) throw new Error('Could not prepare the lesson right now. Please try again.');
  cache[key] = L;
  const keys = Object.keys(cache); if (keys.length > 80) delete cache[keys[0]];
  st.save();
  return L;
}
// "I do not understand": teach the concepts again, simpler each time, with practical examples
export async function explainMore(api, { rm, stage, points, round = 1, level, lang = 'English', model }) {
  const j = await api.chatJson([
    { role: 'system', content: `You are a patient teacher. The learner did not understand the ideas of this step, so explain them again ${round > 1 ? 'even more simply than before, with everyday analogies' : 'clearly and simply'}. For each idea give a plain explanation and one practical real life or work example. Return JSON only: {"parts":[{"idea":"short name of the idea","explain":"2 to 4 short simple sentences","example":"one concrete practical example"}],"say":"one sentence the learner can say in an interview to show they understand","quiz":{"q":"one easy question to check understanding","a":"the correct answer in one sentence"}}. Write in simple ${lang} for level ${level}.` },
    { role: 'user', content: `Plan: ${rm.title}\nStep: ${stage.title}\nGoal: ${stage.goal}\nIdeas to explain: ${points.join(' | ')}${appContext(rm, 800)}` }],
  { model, temperature: 0.4, maxTokens: 1800 });
  const parts = (j.parts || []).map(p => ({ idea: String(p.idea || ''), explain: String(p.explain || ''), example: String(p.example || '') })).filter(p => p.explain).slice(0, 6);
  if (!parts.length) throw new Error('Could not explain right now. Please try again.');
  return { parts, say: String(j.say || ''), quiz: j.quiz?.q ? { q: String(j.quiz.q), a: String(j.quiz.a || '') } : null };
}
export async function gradeAnswer(api, { question, answer, goal, level, lang = 'English', model, know = [] }) {
  const j = await api.chatJson([
    { role: 'system', content: `You are a fair speaking examiner. The learner answered the question out loud (a speech transcript, so ignore punctuation). Judge both the content (does it answer the question well, with the knowledge and ideas this step needs) and the language, for the step goal and the learner level. Return JSON only: {"score":0 to 100,"good":"one thing done well","fix":["up to 3 most important problems in simple words"],"teach":"if knowledge or ideas were missing, teach them in 2 to 4 short sentences, otherwise empty","better":"an improved version of the answer that keeps the learner's ideas, natural and at their level"}. A score of ${PASS} or more means ready for the next step.` },
    { role: 'user', content: `Step goal: ${goal}${know.length ? `\nKey facts for this step: ${know.join(' ')}` : ''}\nLearner level: ${level}\nLanguage: ${lang}\nQuestion: ${question}\nAnswer: <answer>${safeTag(answer)}</answer>` }],
  { model, temperature: 0.2, maxTokens: 900 });
  const score = Math.max(0, Math.min(100, Math.round(+j.score || 0)));
  return { score, passed: score >= PASS, good: String(j.good || ''), fix: (j.fix || []).map(String).slice(0, 3), teach: String(j.teach || ''), better: String(j.better || '') };
}

// ---------------------------------------------------------------- screens
function view(ctx, html) { ctx.view.innerHTML = html; window.scrollTo(0, 0); }
function say(ctx, text) { ctx.voice.stop(); ctx.voice.rate = ctx.S().rate; ctx.voice.pick(ctx.S().voiceURI); ctx.voice.say(text); }

export function roadmapView(ctx, rm, backTo, opts = {}) {
  const st = ctx.store;
  const cur = currentStage(st, rm), done = Math.min(cur, rm.stages.length);
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Your plan</div><h1>${esc(rm.title)}</h1>
    <p class="lead">${esc(rm.intro || '')}</p>${appSummary(rm)}
    <div class="card rmhead"><div class="row"><b class="grow">${done} of ${rm.stages.length} steps done</b><span class="pill">${Math.round((done / rm.stages.length) * 100)}%</span></div>
      <div class="goalline"><div style="width:${(done / rm.stages.length) * 100}%"></div></div>
      <p class="muted small" style="margin:10px 0 0">Each step: learn then practise then pass the check. The next step opens when you pass.</p>
      ${cur >= rm.stages.length ? '<p class="good" style="margin:10px 0 0">You finished this plan. Keep practising any step.</p>' : rmPlanOf(st.s, rm) ? '' : `<button class="btn primary" id="go" style="margin-top:12px">${esc(nextStepLabel(st, rm))}</button>`}</div>
    ${trendCard(rm)}${rmPlanCard(st, rm)}
    <div class="list rmsteps">${rm.stages.map((s, i) => { const x = stageState(st, rm, i);
      return `<button class="li ${x.open ? '' : 'locked'} ${i === cur ? 'sel' : ''}" data-i="${i}"><span class="ic stepn ${x.passed ? 'ok' : ''}">${x.passed ? '<span class="tickc">✓</span>' : x.open ? i + 1 : '🔒'}</span>
        <span class="grow"><b>${s.lv ? `<span class="pill lvp">${s.lv}</span> ` : ''}${esc(s.title)}${s.gap ? ' <span class="pill gapp">Gap</span>' : ''}</b><span class="muted small">${esc(s.goal)}</span>${x.score != null ? `<span class="small">Check score ${x.score}</span>` : ''}</span><span class="chev">›</span></button>`; }).join('')}</div>
    ${opts.free ? `<button class="btn ghost" id="free" style="margin-top:14px">${esc(opts.freeLabel || 'Free practice')}</button>` : ''}
    ${rm.mine || rm.job ? '<button class="btn ghost" id="del" style="margin-top:8px">Remove this plan</button>' : ''}`);
  const again = () => roadmapView(ctx, rm, backTo, opts);
  $('bk').onclick = backTo;
  bindRmPlanCard(ctx, rm, again);
  if ($('trendgo')) $('trendgo').onclick = async () => {
    let api; try { api = ctx.api(); } catch (e) { return ctx.toast(e.message, 4000); }
    const b = $('trendgo'); b.disabled = true; b.textContent = 'Searching what interviewers ask now…';
    try {
      const t = await trendingTopics(api, { field: trendField(rm), goal: rm.job?.goal || 'interview', level: st.level() });
      const nrm = withTrends(rm, t), list = st.s.roadmaps || [], k = list.findIndex(r => r.id === rm.id);
      if (k >= 0) list[k] = nrm; st.save();
      ctx.toast(t.searched ? 'Trending topics found on the web' : 'Trending topics added from what Ava knows', 3500);
      roadmapView(ctx, nrm, backTo, opts);
    } catch (e) { ctx.toast(e.message, 4000); if ($('trendgo')) { b.disabled = false; b.textContent = 'Try again'; } }
  };
  if ($('go')) $('go').onclick = () => stageView(ctx, rm, cur, again);
  if ($('free')) $('free').onclick = () => opts.free(again);
  if ($('del')) $('del').onclick = () => { if (!confirm('Remove this plan and its progress?')) return; st.s.roadmaps = (st.s.roadmaps || []).filter(r => r.id !== rm.id); delete (st.s.rmProgress || {})[rm.id]; st.save(); backTo(); };
  ctx.view.querySelectorAll('[data-i]').forEach(b => (b.onclick = () => {
    const i = +b.dataset.i;
    if (!stageState(st, rm, i).open) return ctx.toast('Pass the check of the step before to open this one', 3500);
    stageView(ctx, rm, i, again);
  }));
}

function trendCard(rm) {
  if (!trendField(rm) || !rm.stages) return '';
  const t = rm.stages.find(s => s.id === 'trend')?.trend;
  return `<section class="card trendcard"><div class="row"><div class="grow"><div class="eyebrow">Trending now</div>
    <b>${t ? `Updated ${esc(t.when)}` : 'What interviewers ask about right now'}</b>
    <span class="muted small">${t ? (t.searched ? 'Found with a web search' : 'From what Ava knows. Not checked on the web') : 'New tools, practices and news in your field, found with a web search'}</span></div>
    ${t ? `<span class="pill ${t.searched ? 'okp' : ''}">${t.searched ? 'Web' : 'AI'}</span>` : ''}</div>
    ${!t || trendOld(rm) ? `<button class="btn ${t ? '' : 'primary'}" id="trendgo" style="margin-top:10px">${t ? 'Refresh trending topics' : 'Add trending topics'}</button>` : ''}</section>`;
}
export function stageView(ctx, rm, i, backTo) {
  const st = ctx.store, s = rm.stages[i], x = stageState(st, rm, i), ref = { id: rm.id, stage: s.id };
  if (st.s.rmActive !== rm.id) { st.s.rmActive = rm.id; st.save(); }   // the plan the learner works on shows on Home
  const tops = stageTopics(st, rm, s);
  const nextPart = !x.learned ? 'learn' : !x.talks ? 'prac' : !x.passed ? 'chk' : null;
  const part = (n, title, sub, state, id) => `<button class="li rmpart ${state}${id === nextPart ? ' next' : ''}" id="${id}"><span class="ic stepn ${state === 'done' ? 'ok' : ''}">${state === 'done' ? '<span class="tickc">✓</span>' : n}</span><span class="grow"><b>${title}</b><span class="muted small">${sub}</span></span><span class="chev">›</span></button>`;
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Step ${i + 1} of ${rm.stages.length}</div><h1>${esc(s.title)}</h1>
    <p class="lead">${esc(s.goal)}</p>${s.why ? `<p class="muted small whyline">${s.gap ? '<span class="pill gapp">Gap</span> ' : ''}${esc(s.why)}</p>` : ''}
    <div class="list">
      ${part(1, 'Learn', 'Key ideas, phrases and a model answer', x.learned ? 'done' : '', 'learn')}
      ${part(2, 'Practise', x.talks ? `${x.talks} talk${x.talks === 1 ? '' : 's'} done` : 'Talk with Ava on the topics below', x.talks ? 'done' : '', 'prac')}
      ${part(3, 'Check', x.passed ? `Passed with ${x.score}` : x.score != null ? `Last score ${x.score}. Pass mark ${PASS}` : `Answer one question. Pass mark ${PASS}`, x.passed ? 'done' : '', 'chk')}</div>
    <button class="btn primary big" id="gonext" style="margin-top:14px">${{ learn: 'Start the lesson', prac: 'Practise with Ava', chk: 'Take the check' }[nextPart] || (i + 1 < rm.stages.length ? 'Go to the next step' : 'Back to my plan')}</button>
    ${s.trend && tops.some(t => t.concept) ? `<div class="sect">Concepts to prepare <span class="muted small">${tops.filter(t => t.concept).length}</span></div><div class="conceptl">${tops.filter(t => t.concept).map(t => `<details class="card concept"><summary><b>${esc(t.title)}</b><span class="pill ${t.from === 'news' ? '' : 'okp'}">${t.from === 'news' ? 'New in the field' : 'In job posts'}</span></summary><p>${esc(t.concept)}</p>${t.why ? `<p class="muted small">${esc(t.why)}</p>` : ''}<p class="small"><b>Interview question:</b> ${esc(t.q)}</p></details>`).join('')}</div>` : ''}
    ${s.trend?.sources?.length ? `<details class="card small"><summary class="muted">Where these come from (${s.trend.sources.length})</summary>${s.trend.sources.map((x, k) => `<button class="li" data-src="${k}"><span class="grow"><b>${esc(x.title || new URL(x.url).hostname)}</b><span class="muted small">${esc(new URL(x.url).hostname)}</span></span><span class="chev">›</span></button>`).join('')}</details>` : ''}
    <div class="sect">Questions for this step <span class="muted small">${tops.length}</span></div><div class="list">${tops.map((t, k) => `<button class="li" data-t="${k}"><span class="ic">${esc(t.icon || '🎙')}</span><span class="grow"><b>${esc(t.title)}</b><span class="muted small clamp">${esc(t.q || t.opener || t.goal || '')}</span></span><span class="chev">›</span></button>`).join('')}</div>
    <button class="btn soft" id="more" style="margin-top:12px">More questions for this step</button>`);
  const again = () => stageView(ctx, rm, i, backTo);
  $('bk').onclick = backTo;
  const lp = lessonPhrases(st, rm, s), withPh = sc => (lp.length ? { ...sc, role: `${sc.role} The learner just learned these phrases: ${lp.join(' | ')}. Ask questions where they can use them, and when an answer could use one, suggest it.` } : sc);
  const talkOn = t => ctx.talk({ scenario: withPh(t.role ? { ...t, rm: ref } : {
    id: 'rm_' + s.id, icon: '🎙', title: t.title, opener: t.q, goal: s.goal, rm: ref,
    role: rm.app ? `an experienced interviewer${rm.app.company ? ` at ${rm.app.company}` : ''} hiring a ${rm.app.role}. This part of the interview is about: ${s.title}. ${s.goal} You know the job description and the candidate's CV: JD: ${rm.app.jd.slice(0, 900)} CV: ${rm.app.cv.slice(0, 900)} Ask realistic questions one at a time and refer to real details in the CV. Follow up on weak or vague answers. If an answer shows the candidate does not know something important, briefly explain it with a practical example and then ask them to try again.${s.know?.length ? ` A strong answer shows: ${s.know.join(' ')}` : ''}` : `a friendly expert coach and conversation partner helping the learner with this step: ${s.title}. The goal is: ${s.goal}${rm.job ? ` The learner works as ${rm.job.field}.` : ''}${s.know?.length ? ` Key facts the learner should show: ${s.know.join(' ')}` : ''} Start with the opening line, ask one question at a time, go deeper with each answer and gently correct ideas that are wrong or missing.` }) });
  $('learn').onclick = () => learnView(ctx, rm, i, again);
  $('gonext').onclick = () => (nextPart ? $(nextPart).click() : i + 1 < rm.stages.length ? stageView(ctx, rm, i + 1, backTo) : backTo());
  $('prac').onclick = () => talkOn(tops[(x.talks || 0) % tops.length]);   // a new question each time
  $('more').onclick = async () => {
    const b = $('more'); b.disabled = true; b.textContent = 'Finding new questions…';
    try { const n = await moreTopics(ctx.api(), st, rm, s, { level: st.level(), lang: LANGS[langOf(st.s)].name, model: ctx.S().chatModel }); ctx.toast(`${n} new questions added`, 2500); again(); }
    catch (e) { ctx.toast(e.message, 4000); if ($('more')) { b.disabled = false; b.textContent = 'More questions for this step'; } }
  };
  $('chk').onclick = () => {
    if (!x.learned) return ctx.toast('Do the lesson first, then the check', 3500);
    checkView(ctx, rm, i, again);
  };
  ctx.view.querySelectorAll('[data-t]').forEach(b => (b.onclick = () => talkOn(tops[+b.dataset.t])));
  ctx.view.querySelectorAll('[data-src]').forEach(b => (b.onclick = () => { const u = s.trend.sources[+b.dataset.src]?.url; if (u && u.startsWith('https://')) openLink(u); }));   // opens outside the app, never inside it
}

async function learnView(ctx, rm, i, backTo) {
  const st = ctx.store, s = rm.stages[i];
  const mean = langOf(st.s) !== 'en' || showMeaning(st.level());
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Learn<span class="sep"></span>Step ${i + 1}</div><h1>${esc(s.title)}</h1><div id="lv"><div class="card center muted">Preparing your lesson…</div></div>`);
  $('bk').onclick = backTo;
  let L;
  try { L = await lessonFor(ctx, rm, s); }
  catch (e) { if ($('lv')) { $('lv').innerHTML = `<div class="card"><p>${esc(e.message)}</p><button class="btn" id="again">Try again</button></div>`; $('again').onclick = () => learnView(ctx, rm, i, backTo); } return; }
  if (!$('lv')) return;
  $('lv').innerHTML = `<div class="card"><div class="lbl2">Key ideas</div>${L.points.map(p => `<p>${esc(p)}</p>`).join('')}</div>
    <div class="card"><div class="lbl2">Useful phrases</div><p class="muted small" style="margin:-4px 0 4px">Tap a phrase to hear it.</p>${L.phrases.map((p, k) => `<button class="ex" data-p="${k}">🔊 ${esc(p.text)}${mean && p.meaning ? `<span class="exm">${esc(p.meaning)}</span>` : ''}</button>`).join('')}</div>
    <div class="card"><div class="lbl2">Model answer</div><p class="muted">${esc(L.model.q)}</p><p>${esc(L.model.a)}</p>${L.model.mean ? `<p class="mmean">${esc(L.model.mean)}</p>` : ''}<button class="btn small" id="hear">🔊 Hear it</button></div>
    ${L.mistakes.length ? `<div class="card"><div class="lbl2">Avoid these mistakes</div>${L.mistakes.map(m => `<p class="small">${esc(m)}</p>`).join('')}</div>` : ''}
    <div id="xm"></div>
    <button class="btn soft" id="explain">I do not understand. Explain more simply</button>
    <div class="card sayhint"><b>Next: learn it by speaking</b><ol class="steps3"><li>Say the ${L.phrases.length} phrases</li>${s.patterns?.length ? `<li>Make your own sentences with ${s.patterns.length} patterns</li>` : ''}<li>Build your own answer about your life</li></ol><p class="muted small" style="margin:0">You learn English when you say it, not when you read it.</p></div>
    <button class="btn primary" id="got">I understand. Now say the phrases</button>`;
  ctx.view.querySelectorAll('[data-p]').forEach(b => (b.onclick = () => say(ctx, L.phrases[+b.dataset.p].text)));
  $('hear').onclick = () => say(ctx, L.model.a);
  let round = 0;
  $('explain').onclick = async () => {
    const b = $('explain'); b.disabled = true; b.textContent = 'Ava is preparing a simpler explanation…';
    try {
      const X = await explainMore(ctx.api(), { rm, stage: s, points: s.know?.length ? s.know : L.points, round: ++round, level: st.level(), lang: LANGS[langOf(st.s)].name, model: ctx.S().chatModel });
      if (!$('xm')) return;
      $('xm').innerHTML = `<div class="card explain"><div class="lbl2">Explained more simply</div>${X.parts.map(p => `<div class="xpart"><b>${esc(p.idea)}</b><p>${esc(p.explain)}</p>${p.example ? `<p class="xex"><span>Example</span> ${esc(p.example)}</p>` : ''}</div>`).join('')}
        ${X.say ? `<div class="lbl2">Say it like this</div><button class="ex" id="xsay">🔊 ${esc(X.say)}</button>` : ''}
        ${X.quiz ? `<div class="lbl2">Quick check</div><p>${esc(X.quiz.q)}</p><details><summary class="muted small">Show the answer</summary><p class="good">${esc(X.quiz.a)}</p></details>` : ''}</div>`;
      if ($('xsay')) $('xsay').onclick = () => say(ctx, X.say);
      $('xm').scrollIntoView({ behavior: 'smooth', block: 'start' });
      b.textContent = 'Still not clear. Explain again even simpler';
    } catch (e) { ctx.toast(e.message, 4000); b.textContent = 'I do not understand. Explain more simply'; }
    b.disabled = false;
  };
  $('got').onclick = () => sayDrill(ctx, { eyebrow: `Lesson step ${i + 1}`, title: 'Say the phrases', intro: 'Hear each phrase, then say the full sentence.',
    items: L.phrases, meanings: mean, back: () => learnView(ctx, rm, i, backTo),
    onDone: res => {
      const ok = res.filter(r => r.ok).length, need = Math.ceil(res.length / 2);
      if (ok < need) { ctx.toast(`${ok} of ${res.length} said well. Say at least ${need} to finish the lesson`, 4500); return learnView(ctx, rm, i, backTo); }
      addPhrases(st.s, L.phrases, { rm: rm.id, stage: s.id });
      mark(st, { id: rm.id, stage: s.id }, { learned: true });
      ctx.toast(`${ok} of ${res.length} phrases said well`, 2500);
      // then build sentences with the step's patterns, then the learner's own answer about their life
      const own = () => ownAnswerView(ctx, { key: `${rm.id}|${s.id}`, question: L.model.q || s.topics[0]?.q || L.check, example: L.model.a, from: { rm: rm.id, stage: s.id },
        back: backTo, onDone: () => { ctx.toast('Lesson done. Now practise with Ava', 3000); backTo(); } });
      if (s.patterns?.length) patternDrill(ctx, { patterns: s.patterns, meanings: mean, back: backTo, onDone: own });
      else own();
    } });
}

async function checkView(ctx, rm, i, backTo) {
  const st = ctx.store, s = rm.stages[i], lang = LANGS[langOf(st.s)].name;
  let L; try { L = await lessonFor(ctx, rm, s); } catch (e) { return ctx.toast(e.message, 4000); }
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Check<span class="sep"></span>Step ${i + 1}</div><h1>${esc(s.title)}</h1>
    <div class="card"><p class="lead" style="margin:0">${esc(L.check)}</p>${L.checkMean ? `<p class="mmean">${esc(L.checkMean)}</p>` : ''}<button class="btn small" id="hq" style="margin-top:10px">🔊 Hear the question</button></div>
    <p class="muted small">Speak for at least 30 seconds. Pass mark ${PASS}. If you do not pass, Ava teaches what was missing and you try again.</p>
    <button class="btn primary big" id="rec">🎙 Answer now</button><button class="btn ghost" id="typ">Type instead</button>
    <div id="tbx" hidden><textarea id="ta" rows="4" placeholder="Type your answer"></textarea><button class="btn" id="tsend">Send</button></div>
    <p class="muted center" id="status"></p><div id="res"></div>`);
  $('bk').onclick = () => { ctx.stopListening?.(); backTo(); };
  $('hq').onclick = () => say(ctx, L.check);
  const grade = async text => {
    if (!text || text.split(/\s+/).length < 5) { $('status').textContent = 'Please say a little more and try again.'; return; }
    $('status').textContent = 'Checking your answer…';
    try {
      const r = await gradeAnswer(ctx.api(), { question: L.check, answer: text, goal: s.goal, level: st.level(), lang, model: ctx.S().chatModel, know: s.know || L.points });
      mark(st, { id: rm.id, stage: s.id }, { score: r.score, passed: r.passed || !!stageState(st, rm, i).passed });
      if (!$('res')) return;
      $('status').textContent = '';
      if (r.passed) celebrate();
      const up = r.passed && isLangPath(rm.id) ? levelUpAfter(st, rm, s.id) : null;
      if (up) setTimeout(() => ctx.toast(`Level up. Your ${lang} is now ${up}, ${LV_NAME[up].toLowerCase()}`, 5000), 600);
      $('res').innerHTML = `<div class="card ${r.passed ? 'passcard' : 'failcard'}"><div class="row"><b class="grow">${r.passed ? 'Passed. The next step is open' : 'Not yet. Learn this and try again'}</b><span class="pill">${r.score}</span></div>
        <p class="muted small">You said: ${esc(text)}</p>
        ${r.good ? `<div class="lbl2">Good</div><p>${esc(r.good)}</p>` : ''}
        ${r.fix.length ? `<div class="lbl2">Fix</div>${r.fix.map(f => `<p class="small">${esc(f)}</p>`).join('')}` : ''}
        ${r.teach ? `<div class="lbl2">Learn this</div><p>${esc(r.teach)}</p>` : ''}
        ${r.better ? `<div class="lbl2">A better answer</div><p>${esc(r.better)}</p><div class="btnrow"><button class="btn small" id="hb">🔊 Hear it</button>${chunks(r.better).length ? '<button class="btn small" id="sb">🎙 Say it yourself</button>' : ''}</div>` : ''}</div>
        ${r.passed ? `<button class="btn primary" id="nx">${i + 1 < rm.stages.length ? 'Go to the next step' : 'Back to the plan'}</button>` : '<button class="btn primary" id="rv">Review the lesson</button><button class="btn" id="re">Try the check again</button>'}`;
      if ($('hb')) $('hb').onclick = () => say(ctx, r.better);
      if ($('sb')) $('sb').onclick = () => sayDrill(ctx, { eyebrow: 'Better answer', title: 'Say the better answer', intro: 'One sentence at a time. Saying it makes it yours.',
        items: chunks(r.better), meanings: false, back: () => checkView(ctx, rm, i, backTo),
        onDone: res => { ctx.toast(`${res.filter(x => x.ok).length} of ${res.length} sentences said well`, 3000); (r.passed && i + 1 < rm.stages.length) ? stageView(ctx, rm, i + 1, () => roadmapView(ctx, rm, () => ctx.go('practice'))) : r.passed ? backTo() : checkView(ctx, rm, i, backTo); } });
      if ($('nx')) $('nx').onclick = () => (i + 1 < rm.stages.length ? stageView(ctx, rm, i + 1, () => roadmapView(ctx, rm, () => ctx.go('practice'))) : backTo());
      if ($('rv')) $('rv').onclick = () => learnView(ctx, rm, i, backTo);
      if ($('re')) $('re').onclick = () => checkView(ctx, rm, i, backTo);
      ctx.feat?.addXp?.(ctx, r.passed ? 20 : 5, 'check');
    } catch (e) { if ($('status')) $('status').textContent = e.message; }
  };
  $('rec').onclick = async () => {
    $('rec').disabled = true;
    const t = await ctx.listenOnce({ status: $('status'), pauseMs: 2500, maxS: 120 });
    if ($('rec')) $('rec').disabled = false;
    if (t) grade(t.text);
  };
  $('typ').onclick = () => { $('tbx').hidden = false; $('ta').focus(); };
  $('tsend').onclick = () => grade($('ta').value.trim());
}

// import your own topics: paste or open a text file
export function importView(ctx, backTo, onDone) {
  view(ctx, `<button class="back" id="bk">‹ Back</button><h1>Import your topics</h1>
    <p class="lead">Paste your own topics or open a text file. One topic per line. Add a question after a colon if you like.</p>
    <div class="card"><label for="nm" style="margin-top:0">Plan name</label><input id="nm" maxlength="40" placeholder="For example My university topics">
      <label for="tx">Topics</label><textarea id="tx" rows="8" placeholder="Climate change: What can people do to help?&#10;My favourite book&#10;Working from home: Is it better than the office?"></textarea>
      <label class="btn">📄 Open a text file<input type="file" id="fl" accept=".txt,.csv,text/plain" hidden></label>
      <p class="muted small" id="cnt">0 topics</p>
      <button class="btn primary" id="mk">Make my plan</button></div>`);
  $('bk').onclick = backTo;
  const count = () => ($('cnt').textContent = `${parseTopics($('tx').value).length} topics`);
  $('tx').oninput = count;
  $('fl').onchange = async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 300000) return ctx.toast('That file is too big'); $('tx').value = await f.text(); count(); };
  $('mk').onclick = () => {
    const topics = parseTopics($('tx').value);
    if (!topics.length) return ctx.toast('Add at least one topic');
    const rm = topicsRoadmap($('nm').value.trim(), topics);
    saveRoadmap(ctx.store, rm);
    ctx.toast(`${topics.length} topics in ${rm.stages.length} steps`, 3500);
    onDone(rm);
  };
}
