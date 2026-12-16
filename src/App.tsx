import { I18nProvider } from "./lib/i18n";
import Sidebar from "./components/Sidebar";
import TitleBar from "./components/TitleBar";

export default function App() {
  return (
    <I18nProvider>
      <div data-testid="app-root" className="flex h-screen bg-bg text-fg">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TitleBar />
          <main className="flex-1 overflow-auto" />
        </div>
      </div>
    </I18nProvider>
  );
}
