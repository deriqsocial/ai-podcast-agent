import { Header } from "./components/layout/Header";
import { useShowStore } from "./stores/showStore";
import { StudioView } from "./components/studio/StudioView";
import { PreShowView } from "./components/preshow/PreShowView";
import { PostShowView } from "./components/postshow/PostShowView";

function App() {
  const phase = useShowStore((s) => s.phase);

  return (
    <div className="flex flex-col h-screen bg-surface-950">
      <Header />

      <main className="flex-1 flex flex-col min-h-0">
        {phase === "pre-show" && <PreShowView />}
        {phase === "live" && <StudioView />}
        {phase === "post-show" && <PostShowView />}
      </main>
    </div>
  );
}

export default App;
