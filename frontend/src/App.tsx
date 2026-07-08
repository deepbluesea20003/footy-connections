import { useEffect, useState } from "react";
import { TabBar, type TabId } from "./components/layout/TabBar";
import { BackgroundShapes } from "./components/layout/BackgroundShapes";
import { GameTab } from "./components/game/GameTab";
import { ConnectionsTab } from "./components/ConnectionsTab";
import { ExplorerTab } from "./components/ExplorerTab";

const TABS: TabId[] = ["game", "connections", "explorer"];

function tabFromHash(): TabId {
  // Hash may carry a query string for deep links (e.g. "#/game?p1=..&p2=..");
  // only the path segment before "?" identifies the tab.
  const id = window.location.hash.replace(/^#\/?/, "").split("?")[0] as TabId;
  return TABS.includes(id) ? id : "game";
}

export default function App() {
  const [tab, setTab] = useState<TabId>(tabFromHash);

  // Keep the URL hash and the active tab in sync (shareable deep links).
  useEffect(() => {
    const onHashChange = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  function changeTab(id: TabId) {
    window.location.hash = `/${id}`;
    setTab(id);
  }

  return (
    <>
    <BackgroundShapes />
    <div className="min-h-screen px-4 py-5 sm:py-12">
      <header className="text-center mb-5 sm:mb-8">
        <h1 className="font-display text-3xl sm:text-5xl font-black tracking-tight">
          <span className="text-turf">Footy</span>
          <span className="text-electric"> Connections</span>
        </h1>
        <p className="mt-2 text-kit-gray text-sm">Six degrees of football, through shared teammates.</p>
      </header>

      <div className="mb-6 sm:mb-10">
        <TabBar active={tab} onChange={changeTab} />
      </div>

      <main className="max-w-5xl mx-auto">
        {tab === "game" && <GameTab />}
        {tab === "connections" && <ConnectionsTab />}
        {tab === "explorer" && <ExplorerTab />}
      </main>
    </div>
    </>
  );
}
