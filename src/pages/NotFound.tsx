import { Chomp } from '../components/pixel/Croc'
import { Arcade, PixelButton, SpeechBubble } from '../components/pixel/kit'

export default function NotFound() {
  return (
    <main className="flex flex-col items-center p-10 text-center">
      <Arcade className="text-4xl text-croc-400 text-outline">404</Arcade>
      <div className="mt-6"><Chomp pose="chomp" chomping scale={3} /></div>
      <SpeechBubble tail="bottom" className="mt-4">Sorry mate… I think I ate this page. 🐊</SpeechBubble>
      <PixelButton to="/" className="mt-6">Back to the billabong</PixelButton>
    </main>
  )
}
