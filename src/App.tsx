import { I18nProvider } from "./lib/i18n";
import { useSnapshot } from "./lib/engine";
import { useRoute } from "./lib/route";
import Sidebar from "./components/Sidebar";
import TitleBar from "./components/TitleBar";
import CloseNoticeDialog from "./components/CloseNoticeDialog";
import TimerScreen from "./screens/timer/TimerScreen";
import FocusesScreen from "./screens/focuses/FocusesScreen";

export default function App() {
  const route = useRoute();
  // One subscription here, so switching pages never shows an empty clock.
  const snap = useSnapshot();
  return (
    <I18nProvider>
      <div data-testid="app-root" className="flex h-screen bg-bg text-fg">
        <Sidebar route={route} timer={snap?.timer ?? null} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TitleBar />
          <main className="flex-1 overflow-auto">
            {route === "timer" ? <TimerScreen snap={snap} /> : <FocusesScreen snap={snap} />}
          </main>
        </div>
      </div>
      <CloseNoticeDialog />
    </I18nProvider>
  );
}
