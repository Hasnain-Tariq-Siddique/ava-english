// Conversation topics: one "topic of the day" for everyone, or a random one. Ava opens with the question and keeps
// the talk on the topic. Works in every language (for non-English, Ava asks the question in that language).
export const TOPIC_GROUPS = [
  ['☕', 'Daily life', [
    ['My morning routine', 'What does a normal morning look like for you?'],
    ['Food I love', 'What is your favourite food, and who makes it best?'],
    ['Cooking', 'Can you cook? What is the one dish you make well?'],
    ['Weekends', 'What did you do last weekend?'],
    ['My home town', 'Tell me about the town or city you grew up in.'],
    ['Shopping', 'Do you prefer shopping online or in the market? Why?'],
    ['Sleep', 'Are you a morning person or a night person?'],
    ['Neighbours', 'How well do you know your neighbours?'],
    ['Weather', 'What kind of weather puts you in a good mood?'],
    ['Tea or coffee', 'Tea or coffee? When do you drink it?'],
    ['My phone', 'Which apps do you use the most every day?'],
    ['Getting around', 'How do you usually travel to work or study?'],
  ]],
  ['💼', 'Work and career', [
    ['My job', 'What do you do, and what do you like about it?'],
    ['A hard day at work', 'Tell me about a really busy or difficult day at work.'],
    ['Dream job', 'If you could have any job in the world, what would it be?'],
    ['Working from home', 'Would you rather work from home or in an office?'],
    ['A good boss', 'What makes someone a good manager?'],
    ['Money and salary', 'Is a high salary more important than enjoying your job?'],
    ['Learning new skills', 'What skill are you learning at the moment?'],
    ['Teamwork', 'Tell me about a time you worked well in a team.'],
    ['First job', 'What was your first job, and what did you learn?'],
    ['Starting a business', 'If you started a business, what would it be?'],
  ]],
  ['💬', 'Opinions', [
    ['Social media', 'Is social media making our lives better or worse?'],
    ['City or village', 'Is life better in a big city or in a village?'],
    ['AI and jobs', 'Will technology take away jobs, or create new ones?'],
    ['Online learning', 'Can you learn as well online as in a classroom?'],
    ['Fame', 'Would you like to be famous? Why or why not?'],
    ['Money and happiness', 'Can money buy happiness?'],
    ['Young and old', 'What can young people learn from older people?'],
    ['Rules', 'Which rule in your country would you change?'],
    ['Exams', 'Are exams a good way to test what students know?'],
    ['Living abroad', 'Would you like to live in another country? Where?'],
  ]],
  ['✈️', 'Travel and culture', [
    ['A trip I loved', 'Tell me about the best trip you have ever taken.'],
    ['Dream holiday', 'If you could travel anywhere next month, where would you go?'],
    ['Festivals', 'What is your favourite festival, and how do you celebrate it?'],
    ['Weddings', 'What happens at a typical wedding where you live?'],
    ['Tourists', 'What should a tourist see and eat in your city?'],
    ['Languages', 'Which languages do you speak, and where did you learn them?'],
    ['Traditions', 'Which family tradition do you want to keep?'],
    ['Street food', 'What street food should everyone try at least once?'],
  ]],
  ['🎬', 'Fun and free time', [
    ['Films and shows', 'What was the last film or show you really enjoyed?'],
    ['Music', 'What kind of music do you listen to, and when?'],
    ['Sport', 'Do you play or watch any sport? Which team do you support?'],
    ['Books', 'Is there a book or story that changed how you think?'],
    ['Games', 'Do you play any games on your phone or with friends?'],
    ['Hobbies', 'What do you do when you have a free evening?'],
    ['Superpowers', 'If you could have one superpower, what would it be?'],
    ['Lottery', 'What would you do if you won a lot of money tomorrow?'],
    ['Pets', 'Do you like animals? Have you ever had a pet?'],
    ['Photos', 'Tell me about a photo on your phone that you like.'],
  ]],
  ['🌱', 'Life and goals', [
    ['Goals this year', 'What is one big goal you have this year?'],
    ['A proud moment', 'Tell me about a moment you were really proud of yourself.'],
    ['A mistake I learned from', 'What is a mistake that taught you something important?'],
    ['Health', 'What do you do to stay healthy?'],
    ['Friends', 'Tell me about your best friend. How did you meet?'],
    ['Family', 'Who in your family are you most like?'],
    ['Childhood', 'What is a happy memory from your childhood?'],
    ['Stress', 'What do you do when you feel stressed?'],
    ['Five years from now', 'Where do you see yourself in five years?'],
    ['Advice', 'What is the best advice anyone ever gave you?'],
  ]],
  ['💻', 'Tech and future', [
    ['Apps I can\'t live without', 'Which app would be hardest for you to give up?'],
    ['Smart homes', 'Would you like a home that is fully controlled by your phone?'],
    ['Online shopping', 'What was the best or worst thing you ever bought online?'],
    ['The future', 'What do you think life will be like in 2050?'],
    ['Electric cars', 'Would you buy an electric car? Why or why not?'],
    ['Screen time', 'How many hours a day do you spend on screens?'],
    ['Online safety', 'How do you keep your accounts and data safe?'],
    ['Space', 'Would you travel to space if you had the chance?'],
  ]],
];

export const TOPICS = TOPIC_GROUPS.flatMap(([icon, group, list]) => list.map(([title, q]) => ({ icon, group, title, q })));

function dayIndex(d = new Date()) { return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }

// same topic for the whole day, a new one tomorrow (spread across groups)
export function topicOfDay(d = new Date()) { return TOPICS[(dayIndex(d) * 7) % TOPICS.length]; }

export function randomTopic(not = '') {
  const pool = TOPICS.filter(t => t.title !== not);
  return pool[Math.floor(Math.random() * pool.length)];
}
