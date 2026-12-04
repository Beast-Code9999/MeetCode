import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './components/AuthProvider'
import { CosmeticsProvider } from './components/CosmeticsProvider'
import { ThemeSync } from './components/ThemeSync'
import { FeedProvider } from './components/FeedProvider'
import { GuestProvider } from './components/GuestProvider'
import { LeaderboardProvider } from './components/LeaderboardProvider'
import { MembersOnly } from './components/MembersOnly'
import { Navbar } from './components/Navbar'
import { NotificationsProvider } from './components/NotificationsProvider'
import { PresenceProvider } from './components/PresenceProvider'
import { ToastProvider } from './components/ToastProvider'
import { ChatPings } from './components/chat/ChatPings'
import { Spinner } from './components/ui'
import { useAuth } from './hooks/useAuth'
import { isPlaceholderHandle } from './lib/guest'
import { supabaseConfigured } from './lib/supabase'
import QuestHome from './pages/QuestHome'
import Login from './pages/Login'
import Onboarding from './pages/Onboarding'
import ClaimHandle from './pages/ClaimHandle'
import AwaitingAccess from './pages/AwaitingAccess'

const Problems = lazy(() => import('./pages/Problems'))
const ProblemPage = lazy(() => import('./pages/Problem'))
const QuestVisit = lazy(() => import('./pages/QuestVisit'))
const Duel = lazy(() => import('./pages/Duel'))
const ArenaList = lazy(() => import('./pages/ArenaList'))
const ArenaLive = lazy(() => import('./pages/ArenaLive'))
const Leaderboard = lazy(() => import('./pages/Leaderboard'))
const Pass = lazy(() => import('./pages/Pass'))
const Shop = lazy(() => import('./pages/Shop'))
const Den = lazy(() => import('./pages/Den'))
const Profile = lazy(() => import('./pages/Profile'))
const Settings = lazy(() => import('./pages/Settings'))
const Admin = lazy(() => import('./pages/Admin'))
const Chat = lazy(() => import('./pages/Chat'))
const Meet = lazy(() => import('./pages/Meet'))
const MeetRoom = lazy(() => import('./pages/MeetRoom'))
const Bugle = lazy(() => import('./pages/Bugle'))
const NotFound = lazy(() => import('./pages/NotFound'))
const KitPreview = import.meta.env.DEV ? lazy(() => import('./dev/KitPreview')) : null
const SceneLab = import.meta.env.DEV ? lazy(() => import('./dev/SceneLab')) : null

function Gate() {
  const { session, profile, loading } = useAuth()
  if (loading) return <Spinner label="Waking up the billabong…" />
  if (!session) return <Login />
  // Guests hatch a critter but skip the handle (SPEC §25); once they sign up they claim a real one.
  if (!profile?.username) return <Onboarding />
  if (!profile.is_guest && isPlaceholderHandle(profile.username)) return <ClaimHandle />
  // SPEC §34 invite-only: real accounts wait at the gate until the admin approves them
  if (!profile.is_guest && !profile.is_admin && profile.access !== 'approved') return <AwaitingAccess />
  return (
    <CosmeticsProvider>
      <ThemeSync />
      <LeaderboardProvider>
        <GuestProvider>
          <FeedProvider>
            <PresenceProvider>
              <NotificationsProvider>
                <ChatPings>
                <Navbar />
                <Suspense fallback={<Spinner />}>
                  <Routes>
                    <Route path="/" element={<QuestHome />} />
                    <Route path="/leaderboard" element={<Leaderboard />} />
                    <Route path="/problems" element={<Problems />} />
                    <Route path="/problem/:id" element={<ProblemPage />} />
                    <Route path="/duel/:id" element={<MembersOnly what="duel your mates"><Duel /></MembersOnly>} />
                    <Route path="/arena" element={<MembersOnly what="enter the Battle Royale"><ArenaList /></MembersOnly>} />
                    <Route path="/arena/:id" element={<MembersOnly what="enter the Battle Royale"><ArenaLive /></MembersOnly>} />
                    <Route path="/quests" element={<Navigate to="/" replace />} />
                    <Route path="/quest/:username" element={<QuestVisit />} />
                    <Route path="/pass" element={<Pass />} />
                    <Route path="/shop" element={<Shop />} />
                    <Route path="/den" element={<Den />} />
                    <Route path="/den/:username" element={<Den />} />
                    <Route path="/profile/:username" element={<Profile />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/admin" element={<Admin />} />
                    <Route path="/chat" element={<MembersOnly what="read and join the Swamp chat"><Chat /></MembersOnly>} />
                    <Route path="/meet" element={<MembersOnly what="race your mates in a Meet room"><Meet /></MembersOnly>} />
                    <Route path="/meet/:code" element={<MembersOnly what="race your mates in a Meet room"><MeetRoom /></MembersOnly>} />
                    <Route path="/bugle" element={<MembersOnly what="read the Billabong Bugle"><Bugle /></MembersOnly>} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
                </ChatPings>
              </NotificationsProvider>
            </PresenceProvider>
          </FeedProvider>
        </GuestProvider>
      </LeaderboardProvider>
    </CosmeticsProvider>
  )
}

function SetupNeeded() {
  return (
    <main className="mx-auto max-w-lg p-10">
      <h1 className="text-2xl font-black">⚙️ Supabase not configured</h1>
      <p className="mt-3 text-zinc-400">
        Copy <code className="text-amber-300">.env.example</code> to <code className="text-amber-300">.env</code>, fill in
        <code className="text-amber-300"> VITE_SUPABASE_URL</code> and <code className="text-amber-300">VITE_SUPABASE_ANON_KEY</code>, then restart{' '}
        <code>npm run dev</code>.
      </p>
    </main>
  )
}

export default function App() {
  if (KitPreview && window.location.pathname === '/__kit')
    return (
      <Suspense fallback={null}>
        <KitPreview />
      </Suspense>
    )
  if (SceneLab && window.location.pathname === '/__scenes')
    return (
      <Suspense fallback={null}>
        <SceneLab />
      </Suspense>
    )
  if (!supabaseConfigured) return <SetupNeeded />
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ToastProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
