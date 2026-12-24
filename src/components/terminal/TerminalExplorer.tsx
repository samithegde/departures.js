import { useRef, useState } from "react";
import { ArrowDown, ArrowUpRight, ChevronLeft, ChevronRight, Compass, Expand, Info, Mouse, Plane, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { Canvas } from "@react-three/fiber";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AIRPORTS, STOPS, type AirportId } from "./airports";
import TerminalScene from "./TerminalScene";
import { useAirportAudio } from "./useAirportAudio";
import terminalAmbience from "@/assets/audio/terminal-ambience.mp3.asset.json";

export interface NavigationState {
  progress: number;
  yaw: number;
  pitch: number;
  reset: number;
}

export default function TerminalExplorer() {
  const sound = useAirportAudio();
  const [airportId, setAirportId] = useState<AirportId>("YYZ");
  const [ready, setReady] = useState(false);
  const [stop, setStop] = useState(0);
  const [info, setInfo] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [fullscreenError, setFullscreenError] = useState("");
  const wrapper = useRef<HTMLDivElement>(null);
  const nav = useRef<NavigationState>({ progress: 0, yaw: 0, pitch: 0, reset: 0 });
  const airport = AIRPORTS.find((item) => item.id === airportId) ?? AIRPORTS[0]!;

  const goTo = (index: number) => {
    const next = Math.max(0, Math.min(STOPS.length - 1, index));
    nav.current.progress = next / (STOPS.length - 1);
    nav.current.yaw = 0;
    nav.current.pitch = 0;
    setStop(next);
  };
  const changeAirport = (id: AirportId) => {
    if (id === airportId) return;
    nav.current = { progress: 0, yaw: 0, pitch: 0, reset: nav.current.reset + 1 };
    setAirportId(id);
    setStop(0);
  };
  const fullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await wrapper.current?.requestFullscreen();
      setFullscreenError("");
    } catch {
      setImmersive(true);
      setFullscreenError("Full screen isn’t available here. The controls are hidden for an unobstructed view.");
    }
  };

  return (
    <main className={`terminal-explorer ${immersive ? "is-immersive" : ""}`} ref={wrapper}>
      <audio ref={sound.audio} src={terminalAmbience.url} loop preload="none" data-testid="airport-audio" />
      <div className="scene-container" data-testid="terminal-scene" {...(ready ? { "data-scene-ready": "1" } : {})}>
        <Canvas shadows dpr={[1, 1.5]} camera={{ position: [13, 3.2, 42], fov: 64, near: 0.2, far: 230 }} gl={{ antialias: true, alpha: false }}>
          <TerminalScene airport={airport} navigation={nav} onReady={() => setReady(true)} onProgress={(progress) => setStop(Math.min(3, Math.round(progress * 3)))} />
        </Canvas>
      </div>
      {!ready && <div className="scene-loading"><Plane size={28} /><span>Opening the terminal</span><span className="loading-line" /></div>}
      <div className="scene-shade" />
      <header className="explorer-header explorer-ui">
        <div className="experience-wordmark"><Plane size={23} strokeWidth={1.4} /><div><span>departures.js</span><small>A DIFFERENT PERSPECTIVE</small></div></div>
        <nav className="airport-switcher" aria-label="Choose airport">
          {AIRPORTS.map((item) => <button key={item.id} className={airportId === item.id ? "airport-tab active" : "airport-tab"} onClick={() => changeAirport(item.id)} aria-pressed={airportId === item.id} aria-label={`Explore ${item.name}`}><span>{item.id}</span><small>{item.city}</small></button>)}
        </nav>
        <div className="header-actions"><span className="experience-tag">LIVE 3D EXPERIENCE</span><button className="icon-button" aria-label={sound.enabled ? "Mute airport sounds" : "Enable airport sounds"} aria-pressed={sound.enabled} title={sound.enabled ? "Mute airport sounds" : "Enable airport sounds"} onClick={() => void sound.toggle()}>{sound.enabled ? <Volume2 size={19} /> : <VolumeX size={19} />}</button><button className="icon-button" aria-label="About this experience" onClick={() => setInfo(true)}><Info size={19} /></button><button className="icon-button" aria-label="Enter full screen" onClick={fullscreen}><Expand size={19} /></button></div>
      </header>
      <div className="terminal-location explorer-ui"><span>{airport.country}</span><span className="location-divider">/</span><span>{airport.terminal}</span></div>
      <aside className="view-tools explorer-ui" aria-label="View controls">
        {sound.enabled && <label className="airport-volume"><Volume2 size={15} /><input aria-label="Airport sound volume" type="range" min="0" max="1" step="0.05" value={sound.volume} onChange={(event) => sound.changeVolume(Number(event.target.value))} /></label>}
        <button className="icon-button" aria-label="Reset view" title="Reset view" onClick={() => { nav.current.reset += 1; goTo(0); }}><RotateCcw size={18} /></button>
        <span className="tools-divider" />
        <button className="icon-button" aria-label="Hide interface" title="Hide interface" onClick={() => setImmersive(true)}><Compass size={20} /></button>
        <span className="vertical-label">LOOK AROUND</span>
      </aside>
      <section className="scene-caption explorer-ui" aria-live="polite"><div className="caption-eyebrow"><span className="caption-line" />{airport.id} <span> / </span> {airport.terminal.toUpperCase()}</div><h1>{airport.name}<ArrowUpRight size={36} strokeWidth={1} /></h1><p>{airport.area}</p></section>
      <footer className="explorer-footer explorer-ui">
        <div className="movement-hint"><div className="mouse-outline"><Mouse size={19} strokeWidth={1.3} /><ArrowDown size={11} /></div><div><strong>Scroll to explore</strong><span>Drag to look around</span></div></div>
        <div className="tour-navigation"><button className="icon-button" aria-label="Previous viewpoint" onClick={() => goTo(stop - 1)} disabled={stop === 0}><ChevronLeft size={18} /></button><div className="tour-stop"><span className="tour-number">0{stop + 1}<span> / 04</span></span><span>{STOPS[stop]}</span><div className="tour-dots">{STOPS.map((name, index) => <button key={name} aria-label={`Go to ${name}`} aria-pressed={stop === index} className={stop === index ? "active" : ""} onClick={() => goTo(index)} />)}</div></div><button className="icon-button" aria-label="Next viewpoint" onClick={() => goTo(stop + 1)} disabled={stop === 3}><ChevronRight size={18} /></button></div>
        <div className="keyboard-hint"><span className="key-cap">W</span><span className="key-cap">A</span><span className="key-cap">S</span><span className="key-cap">D</span><span>to move</span></div>
      </footer>
      {immersive && <button className="restore-interface" onClick={() => { setImmersive(false); setFullscreenError(""); }}><X size={15} /> Show controls</button>}
      {fullscreenError && <div className="fullscreen-note" role="status">{fullscreenError}</div>}
      {sound.error && <div className="fullscreen-note" role="status">{sound.error}</div>}
      <Dialog open={info} onOpenChange={setInfo}><DialogContent className="terminal-dialog"><span className="dialog-eyebrow">BEFORE YOU DEPART</span><DialogTitle>{airport.name}</DialogTitle><DialogDescription>{airport.description}</DialogDescription><div className="architecture-note"><span>THE ARCHITECTURE</span><p>{airport.architecture}</p></div><div className="info-controls"><p><Mouse size={16} /> Scroll to travel through the hall. Drag to look around.</p><p><Compass size={16} /> Use WASD or the arrows to explore. R resets your view.</p></div><p className="fidelity-note">A reference-informed architectural recreation, not a measured digital twin. Layouts, signage, and details are approximate. Flight displays are illustrative, not live.</p><a className="official-link" href={airport.website} target="_blank" rel="noreferrer">Official airport website<ArrowUpRight size={16} /></a></DialogContent></Dialog>
    </main>
  );
}