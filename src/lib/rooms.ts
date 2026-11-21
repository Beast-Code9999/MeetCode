const ADJ = ['salty', 'sneaky', 'muddy', 'sunny', 'stormy', 'sleepy', 'cheeky', 'turbo', 'mighty', 'humid']
const NOUN = ['barra', 'croc', 'mango', 'gecko', 'magpie', 'wallaby', 'jabiru', 'frog', 'billabong', 'mangrove']

/** Friendly Meet room codes like "salty-barra-42" (matches the chat room check constraint). */
export function newRoomCode() {
  const r = (xs: string[]) => xs[Math.floor(Math.random() * xs.length)]
  return `${r(ADJ)}-${r(NOUN)}-${Math.floor(10 + Math.random() * 90)}`
}
