// Communication skills: real conversations from many kinds of work. Each track has role-plays where Ava plays
// the other person, plus a coaching focus that Ava keeps in mind (the learner's goal is shown on screen).
const T = (id, icon, title, sub, focus, list) => ({ id, icon, title, sub, focus,
  scenarios: list.map(([title, role, goal, opener], i) => ({ id: `${id}${i}`, icon, title, role, goal, opener, track: id })) });

export const TRACKS = [
  T('sales', '📈', 'Sales', 'Pitch and close a sale', 'good sales talk: ask questions first, link features to the customer\'s needs, handle objections calmly, agree a next step', [
    ['Cold call', 'a busy small-business owner who did not expect this call. Be polite but short on time; only stay if the learner quickly makes it relevant to you.', 'Get their attention in 20 seconds and book a short meeting.', 'Hello? Who is this?'],
    ['Discovery call', 'a potential customer who agreed to a first call. Answer questions honestly, but only share details when the learner asks good open questions.', 'Ask open questions to find the customer\'s real problem.', 'Hi, thanks for calling. So, what did you want to talk about?'],
    ['Product demo', 'a curious but sceptical buyer watching a product demo. Ask "how does that help me?" when the learner lists features without benefits.', 'Explain your product in terms of benefits, not features.', 'Okay, I have fifteen minutes. Show me what this does.'],
    ['Price objection', 'a customer who likes the product but says it is too expensive and a competitor is cheaper. Push back twice before being persuaded by real value.', 'Handle "it\'s too expensive" without dropping the price at once.', 'Honestly, I like it, but it\'s too expensive. The other company is cheaper.'],
    ['Closing the deal', 'a customer who is almost ready to buy but keeps delaying ("let me think about it"). Agree only if the learner suggests a clear, polite next step.', 'Ask for the decision and agree a clear next step.', 'This all sounds good. Let me think about it and get back to you.'],
    ['Follow-up call', 'a customer who went quiet after a meeting two weeks ago. Be friendly but vague until the learner gives a reason to continue.', 'Restart the conversation politely and move it forward.', 'Oh, hi. Sorry, I\'ve been really busy.'],
  ]),
  T('service', '🎧', 'Customer service', 'Calm and polite with any customer', 'calm, polite service: listen, apologise, check details, explain clearly and offer a solution', [
    ['Angry customer', 'a customer whose order arrived late and damaged. Start upset; calm down only when the learner apologises, listens and offers a fix.', 'Calm the customer and offer a solution.', 'This is the second time my order came broken! I want to know what you\'re going to do.'],
    ['Refund request', 'a customer asking for a refund outside the return period. Be polite but persistent.', 'Say no politely, explain the rule, and offer an alternative.', 'Hi, I want to return these shoes and get my money back.'],
    ['Technical help on the phone', 'a customer who is not good with technology and cannot log in to their account. Get confused by jargon.', 'Give simple step-by-step instructions and check understanding.', 'Hello, I can\'t get into my account and I don\'t know what to do.'],
    ['Wrong bill', 'a customer who was charged twice on their bill. Be annoyed but reasonable.', 'Check the details, apologise and explain what happens next.', 'I was charged twice this month. Can you explain that?'],
    ['Escalation', 'a customer who demands to speak to a manager. Calm down if the learner takes ownership.', 'Take ownership instead of passing the customer on.', 'I don\'t want to talk to you. Get me your manager.'],
  ]),
  T('nego', '🤝', 'Negotiation', 'Salary price and deadlines', 'negotiation: state your position, give reasons, ask questions, trade instead of giving in, stay friendly', [
    ['Salary negotiation', 'an HR manager making a job offer with a lower salary than the learner wants. Have some room to move but don\'t give it away easily.', 'Ask for a better salary with reasons, and stay positive.', 'We\'re happy to offer you the job. The salary is fixed at the amount in the letter.'],
    ['Ask for a raise', 'the learner\'s manager, friendly but under budget pressure.', 'Ask for a raise using your results, not your needs.', 'You wanted to talk to me about something?'],
    ['Supplier price', 'a supplier who wants to increase prices by 15%. Accept a smaller increase only if the learner offers something in return.', 'Get a better price by trading, not demanding.', 'I have to tell you, our prices are going up fifteen percent next month.'],
    ['Deadline push-back', 'a client who wants the work delivered one week earlier than planned.', 'Say what is possible, protect quality, offer options.', 'We need this finished by next Friday, not the end of the month.'],
    ['Buying a car', 'a used-car seller who starts with a high price.', 'Bargain politely and get a fair price.', 'Beautiful car, isn\'t it? I can give it to you for a very good price.'],
  ]),
  T('present', '📊', 'Presentations', 'Open strong and answer questions', 'clear presenting: strong opening, signposting (first, next, finally), simple explanations, handling questions', [
    ['Open a presentation', 'an audience member at a team meeting. After the learner\'s opening, ask one question about what is coming next.', 'Open with a hook, say the goal and the structure.', 'Okay everyone, let\'s start. Go ahead whenever you\'re ready.'],
    ['Explain a chart', 'a manager looking at a sales chart the learner is presenting. Ask what the trend means and why.', 'Describe numbers and trends clearly: rose, fell, peaked.', 'So what does this chart tell us?'],
    ['Q&A: hard question', 'a critical audience member who asks tough questions about cost and risk.', 'Answer difficult questions calmly, or say what you will check.', 'Thanks for that. But honestly, isn\'t this plan too expensive?'],
    ['Pitch an idea', 'a senior manager with five minutes. Interrupt if the learner takes too long to get to the point.', 'Pitch an idea in under a minute: problem, idea, benefit, ask.', 'You\'ve got five minutes. What\'s your idea?'],
    ['Wrap up', 'a meeting chair asking the learner to finish their presentation.', 'Summarise the key points and say the next steps.', 'We\'re almost out of time, could you sum up for us?'],
  ]),
  T('meet', '🗓', 'Meetings', 'Updates and opinions', 'meeting language: giving updates, giving opinions, agreeing and disagreeing politely, interrupting politely', [
    ['Weekly update', 'a team lead running a stand-up. Ask what is done, what is next, and any blockers.', 'Give a short, clear update.', 'Morning! Quick round. What did you finish this week?'],
    ['Disagree politely', 'a colleague who strongly proposes an idea the learner thinks is weak.', 'Disagree politely and suggest something better.', 'I think we should launch next week without more testing. Everyone agree?'],
    ['Lead a meeting', 'a team member in a meeting that the learner is chairing. Go off topic sometimes.', 'Run the meeting: agenda, keep on track, agree actions.', 'Hi! So, what\'s on the agenda today?'],
    ['Brainstorming', 'a creative colleague brainstorming ideas to get more customers.', 'Suggest ideas and build on other people\'s ideas.', 'We need more customers next quarter. Any ideas? Anything goes.'],
    ['Online call problems', 'a colleague on a video call with a bad connection who keeps missing words.', 'Handle call problems: ask to repeat, check understanding.', 'Hello? Can you hear me? You\'re breaking up a bit.'],
  ]),
  T('interview', '💼', 'Job interviews', 'Answer with real examples', 'interview answers: structure with situation, action, result; give real examples; sound confident, not arrogant', [
    ['Tell me about yourself', 'a friendly HR interviewer starting the interview.', 'Give a 60-second answer: now, past, why this job.', 'Thanks for coming. So, tell me about yourself.'],
    ['Strengths and weaknesses', 'an HR interviewer asking about strengths and weaknesses. Ask for an example.', 'Give honest strengths with proof, and a real weakness you are improving.', 'What would you say is your biggest strength, and your biggest weakness?'],
    ['Behavioural questions', 'an interviewer asking "tell me about a time when..." questions. Push for specific details.', 'Answer with a real story: situation, action, result.', 'Tell me about a time you had a conflict with someone at work.'],
    ['Why should we hire you?', 'a senior manager in the final interview. A little challenging.', 'Show the value you bring, with examples.', 'We have many good candidates. Why should we hire you?'],
    ['Your questions', 'an interviewer at the end of an interview who asks if the learner has questions.', 'Ask smart questions about the role and the team.', 'That\'s all from my side. Do you have any questions for us?'],
  ]),
  T('lead', '🧭', 'Leadership', 'Feedback and motivation', 'leadership talk: clear expectations, specific feedback, listening, motivating, calm in conflict', [
    ['Give feedback', 'a team member whose work has been late twice. Be a bit defensive at first.', 'Give specific, kind feedback and agree a change.', 'You wanted to see me?'],
    ['Delegate a task', 'a team member who is already busy and not keen to take on more.', 'Explain the task, why it matters, and agree a deadline.', 'Sure, what do you need?'],
    ['Motivate the team', 'a tired team after a hard month. Be quiet and a bit negative.', 'Thank the team and motivate them for the next goal.', 'Honestly, everyone is pretty tired after this month.'],
    ['Settle a conflict', 'one of two team members who are arguing about who should do a task.', 'Listen to both sides and agree a fair solution.', 'I\'m sorry, but I\'m not doing his work again.'],
  ]),
  T('phone', '📞', 'Phone and video calls', 'Calls and bookings', 'phone language: opening and closing a call, spelling and numbers, asking to repeat, confirming details', [
    ['Book an appointment', 'a receptionist at a clinic. Offer times that don\'t fit at first.', 'Book a time that works, and confirm the details.', 'Good morning, City Clinic, how can I help?'],
    ['Leave a message', 'a receptionist taking a message because the person is not available.', 'Leave a clear message with your name, number and reason.', 'I\'m sorry, she\'s in a meeting right now. Can I take a message?'],
    ['Call a company', 'a call-centre agent who needs the account number and details spelled out.', 'Explain your problem and give details clearly.', 'Thank you for calling. Can I have your account number, please?'],
    ['Reschedule a meeting', 'a client whom the learner must call to move a meeting.', 'Apologise, explain and offer new times.', 'Hi! Good to hear from you. Are we still on for tomorrow?'],
  ]),
  T('social', '🎉', 'Small talk and networking', 'Meet people and keep chatting', 'small talk: open questions, sharing a little about yourself, keeping the chat going, ending politely', [
    ['Networking event', 'a friendly professional at a networking event.', 'Introduce yourself and find something in common.', 'Hi, I don\'t think we\'ve met. I\'m Sam.'],
    ['Coffee break chat', 'a colleague from another team at the coffee machine.', 'Make friendly small talk for two minutes.', 'Morning! How\'s your week going so far?'],
    ['Meet a new neighbour', 'a new neighbour who just moved in.', 'Welcome them and have a friendly chat.', 'Hi there! I just moved in next door.'],
    ['End a conversation politely', 'a very talkative person at a party who keeps talking.', 'Leave the conversation politely without being rude.', 'And then, you won\'t believe what happened next...'],
  ]),
  T('health', '🩺', 'Healthcare', 'Patients and doctors', 'healthcare talk: simple words for patients, asking symptoms, showing empathy, giving clear instructions', [
    ['Talk to a doctor', 'a doctor asking about the learner\'s symptoms.', 'Describe your symptoms clearly: what, where, since when.', 'Hello, please have a seat. What seems to be the problem?'],
    ['Patient check-in', 'a nervous patient arriving for an appointment. The learner is the nurse or receptionist.', 'Welcome the patient, take details and calm them.', 'Hi, I have an appointment, but I\'m a bit nervous.'],
    ['Explain a treatment', 'a patient who doesn\'t understand medical words and keeps asking "what does that mean?".', 'Explain a treatment simply and check understanding.', 'The doctor said something about a prescription, but I didn\'t really understand.'],
    ['Pharmacy', 'a pharmacist asking questions before giving medicine.', 'Ask for medicine and answer the pharmacist\'s questions.', 'Hi, how can I help you today?'],
  ]),
  T('needs', '🩺', 'Doctor and daily needs', 'Clinic, bank, shops and offices', 'everyday needs: say clearly what you need, describe the problem, ask questions, check you understood, stay polite and firm',
    [
      ['At the doctor', 'a doctor asking about the health problem of the learner. Ask when it started, where it hurts and what they already took.', 'Describe your symptoms clearly: what, where and since when.', 'Hello, please sit down. What seems to be the problem today?'],
      ['At the pharmacy', 'a pharmacist who asks a few questions before giving medicine.', 'Ask for medicine and understand how to take it.', 'Hi there. What can I get for you?'],
      ['At the bank', 'a bank officer. The learner wants to open an account or fix a problem with their card.', 'Explain what you need and ask about documents and fees.', 'Good morning. How can I help you today?'],
      ['Return something at a shop', 'a shop assistant. The learner bought something that does not work and wants a refund or exchange.', 'Explain the problem politely and ask for a refund or exchange.', 'Hello. Is everything okay with your purchase?'],
      ['Call about a wrong bill', 'a phone company or electricity company agent. The learner was charged too much.', 'Explain the mistake and agree on what happens next.', 'Thank you for calling. How can I help you?'],
      ['Talk to your landlord', 'a landlord. Something in the flat is broken and the learner wants it fixed soon.', 'Explain the problem and agree on a day for the repair.', 'Hi. You wanted to talk to me about the flat?'],
      ['Parent teacher meeting', 'a school teacher meeting the parent of a student.', 'Ask how your child is doing and how you can help at home.', 'Thank you for coming. Shall we talk about how your child is doing?'],
      ['At a government office', 'an officer at a government office. The learner needs a document or a form.', 'Ask what you need and check each step.', 'Next please. What do you need today?'],
    ]),
  T('teach', '🍎', 'Teaching and training', 'Explain and encourage', 'teaching talk: explain step by step, give examples, check understanding, encourage questions', [
    ['Explain a topic', 'a student who finds the topic hard and asks "why?" often.', 'Explain one idea simply with an example.', 'Sorry, I still don\'t get it. Can you explain it again?'],
    ['Parent meeting', 'a worried parent at a parent-teacher meeting.', 'Talk about the child\'s progress kindly and honestly.', 'Hello. I\'m worried about my son\'s marks. What\'s going on?'],
    ['Train a new colleague', 'a new employee on their first day.', 'Explain how things work and make them feel welcome.', 'Hi, it\'s my first day. Where do I start?'],
  ]),
  T('hotel', '🏨', 'Hospitality and travel', 'Hotels restaurants and airports', 'hospitality talk: polite offers, requests, solving small problems, recommending', [
    ['Hotel check-in', 'a guest checking in whose room is not ready. The learner works at reception.', 'Apologise, offer options, and stay friendly.', 'Hi, I have a booking. Is my room ready?'],
    ['Restaurant order', 'a waiter taking an order who needs to check allergies.', 'Order food, ask about the menu, mention an allergy.', 'Good evening! Are you ready to order?'],
    ['Airport problem', 'an airline agent telling the learner that their flight is cancelled.', 'Ask clear questions and get a new flight.', 'I\'m sorry, your flight has been cancelled.'],
    ['Give directions', 'a lost tourist asking for directions.', 'Give clear directions with landmarks.', 'Excuse me, how do I get to the train station from here?'],
  ]),
  T('tech', '💻', 'Tech and cloud', 'Explain tech in plain words', 'tech communication: explain technical ideas simply, report incidents clearly, estimate honestly', [
    ['Explain to a non-technical boss', 'a non-technical manager who wants a simple answer and gets lost in jargon.', 'Explain a technical topic without jargon.', 'Can you explain what the cloud migration means for us, in simple words?'],
    ['Incident report', 'a manager asking about a system outage that happened this morning.', 'Explain what happened, the impact, the fix and prevention.', 'The website was down this morning. What happened?'],
    ['Estimate a task', 'a product owner pushing for a fast estimate.', 'Give an honest estimate and explain the risks.', 'How long will this feature take? Can we have it next week?'],
    ['Code or design review', 'a senior engineer reviewing the learner\'s design and asking hard questions.', 'Explain and defend your design choices politely.', 'I looked at your design. Why did you choose this approach?'],
    ['Help a user', 'a confused user who cannot connect to the company system.', 'Troubleshoot step by step in plain words.', 'Hi, the system isn\'t working on my laptop again.'],
  ]),
  T('free', '🧑‍💻', 'Freelancing and clients', 'Scope price and payment', 'client communication: understanding needs, setting scope, talking about money and deadlines confidently', [
    ['First client call', 'a new client describing a project vaguely. Give details only when asked.', 'Ask questions to understand exactly what the client wants.', 'Hi! So, I need a website, or maybe an app. Something modern.'],
    ['Scope creep', 'a client asking for "one small extra thing" that is not in the agreement.', 'Say no politely or offer it at extra cost.', 'Oh, and can you also add a shop to the site? It\'s just a small thing.'],
    ['Late payment', 'a client who has not paid an invoice that is two weeks late.', 'Ask for payment politely and firmly.', 'Hi! Sorry, what was this about again?'],
    ['Quote a price', 'a client asking for a price and saying others are cheaper.', 'Give your price confidently and explain the value.', 'How much will you charge? Someone else said they could do it for half.'],
  ]),
];

export function track(id) { return TRACKS.find(t => t.id === id); }

// the scenario Ava plays, with the track's coaching focus attached
export function trackScenario(t, sc) {
  return { ...sc, role: `${sc.role} (Keep in mind the skill being practised: ${t.focus}.)`, title: `${t.title}: ${sc.title}` };
}
