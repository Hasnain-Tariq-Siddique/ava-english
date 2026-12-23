// Beginner to advanced for every language that is not English: 20 steps from A1 to C1.
// Each step is a normal roadmap step (learn, practise, check). The lesson, the talks and the check
// are made by Ava in the learner's language at their level, so one plan works for all languages.
import { LANGS } from './langs.js';

export const LV_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1'];
export const LV_NAME = { A1: 'Complete beginner', A2: 'Beginner', B1: 'Intermediate', B2: 'Upper intermediate', C1: 'Advanced' };

const T = (title, q) => ({ title, q });
const S = (lv, title, goal, topics) => ({ lv, title, goal, topics });

const STEPS = [
  // A1: first words and survival
  S('A1', 'Hello and your name', 'Greet people, say your name and where you are from, and say goodbye.', [
    T('Meeting someone', 'Hello! What is your name and where are you from?'), T('Saying goodbye', 'We are finishing our talk. Say goodbye in a friendly way.'), T('How are you', 'How are you today?')]),
  S('A1', 'Numbers, age and phone', 'Count, say your age, your phone number and prices.', [
    T('Your age', 'How old are you? How old are the people in your family?'), T('Phone number', 'What is your phone number? Say it slowly.'), T('Prices', 'This bread costs three. How much is the coffee?')]),
  S('A1', 'Family and people', 'Name your family members and say simple things about them.', [
    T('My family', 'Who is in your family?'), T('A friend', 'Tell me about your best friend. What is their name?'), T('Jobs', 'What do the people in your family do?')]),
  S('A1', 'Food, cafe and shop', 'Order food and drinks, ask for things and pay in a shop.', [
    T('At a cafe', 'You are in a cafe. Order a drink and something to eat.'), T('Likes', 'What food do you like and what food do you not like?'), T('At a shop', 'You want to buy water and fruit. Ask the shopkeeper.')]),
  // A2: daily life
  S('A2', 'Your day and time', 'Tell the time and describe your normal day from morning to night.', [
    T('Daily routine', 'What do you do every day? Start from the morning.'), T('Time', 'What time do you wake up, eat and go to sleep?'), T('Weekend', 'What do you usually do at the weekend?')]),
  S('A2', 'Home and town', 'Describe your home, your area and ask for directions.', [
    T('My home', 'Describe your home. How many rooms are there?'), T('Directions', 'You are lost. Ask how to get to the train station.'), T('My town', 'What is there in your town or city?')]),
  S('A2', 'Last weekend', 'Talk about the past: what you did, where you went and with whom.', [
    T('Yesterday', 'What did you do yesterday?'), T('Last weekend', 'Where did you go last weekend and what did you do?'), T('A holiday', 'Tell me about a holiday you had.')]),
  S('A2', 'Plans and invitations', 'Talk about the future, invite someone and accept or say no politely.', [
    T('Next weekend', 'What are you going to do next weekend?'), T('An invitation', 'Invite me to dinner on Friday.'), T('Saying no', 'I invite you to a party but you are busy. Say no politely.')]),
  // B1: real conversations
  S('B1', 'Travel and problems', 'Book a room, buy a ticket and solve a problem on a trip.', [
    T('At the hotel', 'You arrive at a hotel. Check in and ask about breakfast and wifi.'), T('A problem', 'Your room is too noisy. Explain the problem and ask for a change.'), T('Buying a ticket', 'Buy a train ticket to the next city and ask about the time.')]),
  S('B1', 'Health and the doctor', 'Explain how you feel, describe symptoms and understand advice.', [
    T('At the doctor', 'You feel ill. Tell the doctor what is wrong and since when.'), T('At the pharmacy', 'Ask the pharmacist for something for a headache.'), T('Healthy life', 'What do you do to stay healthy?')]),
  S('B1', 'Work and study', 'Talk about your job or studies, your tasks and what you like about them.', [
    T('My work', 'What do you do and what are your main tasks?'), T('A normal workday', 'Describe a normal day at work or at school.'), T('Good and bad', 'What do you like and not like about your work or studies?')]),
  S('B1', 'Opinions with reasons', 'Say what you think, give a reason and agree or disagree politely.', [
    T('Phones', 'Do people use their phones too much? Why?'), T('City or village', 'Is life better in a city or in a village?'), T('Agree or disagree', 'I think sport is boring. Do you agree?')]),
  // B2: fluent and natural
  S('B2', 'Telling a good story', 'Tell a story with a clear order, details, feelings and a good ending.', [
    T('A surprise', 'Tell me about a time something surprised you.'), T('A mistake', 'Tell me about a mistake you made and what you learned.'), T('A funny moment', 'Tell me the funniest thing that happened to you.')]),
  S('B2', 'Explaining and comparing', 'Explain how something works and compare two options clearly.', [
    T('How it works', 'Explain how to cook your favourite dish step by step.'), T('Compare', 'Compare learning online with learning in a classroom.'), T('Advice', 'A friend wants to move to your country. Give them advice.')]),
  S('B2', 'Discussing news and society', 'Talk about news and social topics with examples and different sides.', [
    T('Technology', 'How has technology changed family life?'), T('Environment', 'What should people do to protect the environment?'), T('Education', 'Should university be free for everyone?')]),
  S('B2', 'Formal situations', 'Speak politely and formally in an interview, a meeting or an official office.', [
    T('Job interview', 'Tell me about yourself and why you want this job.'), T('An official office', 'You need a document from an office. Explain your situation formally.'), T('A complaint', 'Make a polite but firm complaint about a late delivery.')]),
  // C1: advanced and confident
  S('C1', 'Persuading and negotiating', 'Persuade people, handle objections and reach an agreement.', [
    T('Persuade', 'Persuade your manager to let the team work from home two days a week.'), T('Negotiate', 'Negotiate a better price for a car with the seller.'), T('Handle objections', 'I say your idea is too expensive. Answer my objection.')]),
  S('C1', 'Abstract ideas', 'Discuss big ideas like success, happiness and the future with nuance.', [
    T('Success', 'What does success really mean?'), T('The future', 'How will work be different in twenty years?'), T('Happiness', 'Can money buy happiness? Discuss both sides.')]),
  S('C1', 'Natural expressions', 'Use idioms, natural phrases and humour like a native speaker.', [
    T('Expressions', 'Tell me about a bad day using natural expressions people really use.'), T('Small talk', 'Make relaxed small talk with a neighbour you meet in the street.'), T('Humour', 'Tell me a short funny story from your life.')]),
  S('C1', 'Presenting and debating', 'Give a short talk with a clear structure and defend your view in a debate.', [
    T('A short talk', 'Give a two minute talk about a topic you know well.'), T('Debate', 'Social media does more harm than good. Defend your view.'), T('Questions', 'Answer hard questions after your talk.')]),
];

export const isLangPath = id => typeof id === 'string' && id.startsWith('lang|');

export function langPath(code) {
  const L = LANGS[code];
  if (!L || code === 'en') return null;
  return { id: 'lang|' + code, icon: '🌍', title: `${L.name} from beginner to advanced`, lang: code,
    intro: `Twenty steps from your first words to speaking ${L.name} with confidence. Each level ends with a level up.`,
    stages: STEPS.map((s, i) => ({ id: 's' + i, ...s })) };
}

// start at the learner's level: steps below it count as done (they can still open them)
export function placeOnPath(st, rm, level) {
  const all = (st.s.rmProgress ||= {}), p = (all[rm.id] ||= {});
  const placed = (st.s.profile.langPlaced ||= {});
  if (placed[rm.lang]) return false;
  const k = LV_ORDER.indexOf(level);
  rm.stages.forEach(s => { if (LV_ORDER.indexOf(s.lv) < k && !p[s.id]) p[s.id] = { passed: true, skipped: true, learned: true }; });
  placed[rm.lang] = level; st.save();
  return true;
}

// after a passed check: the last step of a level moves the learner up one level. Returns the new level or null
export function levelUpAfter(st, rm, stageId) {
  const code = rm.lang, i = rm.stages.findIndex(s => s.id === stageId);
  if (!code || i < 0) return null;
  const s = rm.stages[i], next = rm.stages[i + 1];
  if (next && next.lv === s.lv) return null;
  const lv = LV_ORDER[Math.min(LV_ORDER.indexOf(s.lv) + 1, LV_ORDER.length - 1)];
  const levels = (st.s.profile.langLevels ||= {});
  if (LV_ORDER.indexOf(levels[code] || 'A1') >= LV_ORDER.indexOf(lv)) return null;
  levels[code] = lv; st.save();
  return lv;
}
