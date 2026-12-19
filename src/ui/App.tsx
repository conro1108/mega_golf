import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Sound } from "../audio";
import { HOLES } from "../holes";
import { loadBest, memoryStorage, saveBestIfBetter, type Storage } from "../persistence";
import { PlaySession, type Snapshot } from "../session";
import { Icon, Logo } from "./Art";

function storage(): Storage {
  const fallback = memoryStorage();
  return {
    getItem(key) {
      try {
        return fallback.getItem(key) ?? localStorage.getItem(key);
      } catch {
        return fallback.getItem(key);
      }
    },
    setItem(key, value) {
      fallback.setItem(key, value);
      try {
        localStorage.setItem(key, value);
      } catch {
        /* Session-only records. */
      }
    },
  };
}

const num = (n: number) => String(n).padStart(2, "0");
const relative = (n: number) => (n === 0 ? "E" : n > 0 ? "+" + n : String(n));
function result(strokes: number, par: number) {
  if (strokes === 1) return "Hole in one!";
  const delta = strokes - par;
  if (delta < -3) return -delta + " under par!";
  return ["Albatross!", "Eagle!", "Birdie!", "Par!", "Bogey", "Double bogey"][delta + 3] ?? "Holed out!";
}

function guide(hud: Snapshot, idea: string | null) {
  if (hud.message) return hud.message;
  if (hud.rolling) return "Tap or press Space for backspin";
  if (hud.lie === "sand") return "Sand slows your shot";
  if (hud.lie === "rough") return "Rough grass slows your shot";
  if (hud.lie === "ice") return "Ice gives you extra roll";
  return hud.strokes === 0 ? idea : null;
}

const empty = () => HOLES.map((): number | null => null);

type Panel = "menu" | "help" | "result" | "round" | null;

export function App() {
  const [store] = useState(storage);
  const [sound] = useState(() => new Sound());
  const [muted, setMuted] = useState(() => store.getItem("megagolf:mute") === "1");
  const [ghost, setGhost] = useState(() => store.getItem("megagolf:ghost") === "1");
  const [index, setIndex] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [scores, setScores] = useState(empty);
  const [panel, setPanel] = useState<Panel>(null);
  const [best, setBest] = useState(false);
  const [hud, setHud] = useState<Snapshot>({
    strokes: 0,
    power: null,
    rolling: false,
    lie: "green",
    message: "",
  });
  const canvas = useRef<HTMLCanvasElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const session = useRef<PlaySession | null>(null);
  const hole = HOLES[index];
  const done = scores.every((s) => s !== null);
  const delta = scores.reduce<number>((total, n, i) => total + (n === null ? 0 : n - HOLES[i].par), 0);

  useEffect(() => () => sound.close(), [sound]);
  useLayoutEffect(() => {
    sound.enabled = !muted;
    store.setItem("megagolf:mute", muted ? "1" : "0");
  }, [muted, sound, store]);

  useLayoutEffect(() => {
    const play = new PlaySession(canvas.current!, index, sound, {
      snapshot: setHud,
      holed(strokes, shots) {
        setScores((old) => old.map((s, i) => (i === index ? (s ?? strokes) : s)));
        setBest(saveBestIfBetter(store, hole.name, { strokes, shots }));
        setPanel("result");
      },
    });
    session.current = play;
    return () => play.destroy();
  }, [attempt, index, hole, sound, store]);

  useLayoutEffect(() => {
    session.current?.setGhost(ghost ? loadBest(store, hole.name)?.shots : undefined);
    store.setItem("megagolf:ghost", ghost ? "1" : "0");
  }, [ghost, attempt, hole, store]);

  useLayoutEffect(() => {
    session.current?.pause(!!panel);
    if (panel) {
      modal.current?.showModal();
      modal.current?.scrollTo(0, 0);
    } else modal.current?.close();
  }, [panel]);

  function start(i: number) {
    setIndex(i);
    setAttempt((n) => n + 1);
    setPanel(null);
    canvas.current?.focus({ preventScroll: true });
  }

  function next() {
    if (done) setPanel("round");
    else {
      let i = (index + 1) % scores.length;
      while (scores[i] !== null) i = (i + 1) % scores.length;
      start(i);
    }
  }

  const resume = () => {
    if (panel === "help") setPanel("menu");
    else if (panel === "menu") setPanel(null);
  };

  const hint = guide(hud, index > 0 ? hole.idea : null);
  const total = scores.reduce<number>((sum, n) => sum + (n ?? 0), 0);
  return (
    <main
      onClick={(e) => {
        if ((e.target as Element).closest("button")) {
          sound.unlock();
          sound.play("click");
        }
      }}
    >
      <canvas
        tabIndex={0}
        ref={canvas}
        aria-label={`Hole ${index + 1}, ${hole.name}. Drag back anywhere to aim. Release to putt. Or use arrow keys and Space.`}
      />
      <header>
        <Logo />
        <div className="hud plaque">
          <div>
            <span>HOLE</span>
            <b>
              {num(index + 1)}
              <small> / {HOLES.length}</small>
            </b>
          </div>
          <div>
            <span>PAR</span>
            <b>{hole.par}</b>
          </div>
          <div>
            <span>STROKES</span>
            <b aria-live="polite">{hud.strokes}</b>
          </div>
        </div>
        <nav>
          <button
            className="square plaque"
            title={muted ? "Enable sound" : "Mute sound"}
            onClick={() => setMuted((m) => !m)}
          >
            <Icon name={muted ? "mute" : "sound"} />
          </button>
          <button className="square plaque" title="Restart hole" onClick={() => start(index)}>
            <Icon name="restart" />
          </button>
          <button className="square plaque" title="Course menu" onClick={() => setPanel("menu")}>
            <Icon name="menu" />
          </button>
        </nav>
      </header>
      <div className="guide plaque">
        {hud.power !== null ? (
          <>
            <strong>POWER</strong>
            <div className="meter">
              <div style={{ width: hud.power + "%" }} />
            </div>
            <b>{hud.power}%</b>
          </>
        ) : hint ? (
          <span>{hint}</span>
        ) : (
          <>
            <Icon name="drag" />
            <span>Drag back to aim</span>
            <i />
            <span>Release to putt</span>
          </>
        )}
      </div>

      <dialog
        ref={modal}
        aria-labelledby="heading"
        onCancel={(e) => {
          e.preventDefault();
          resume();
        }}
      >
        {(panel === "menu" || panel === "help") && (
          <button title={panel === "help" ? "Back" : "Resume"} className="close" onClick={resume}>
            <Icon name="close" />
          </button>
        )}
        {panel === "result" ? (
          <>
            <div className="eyebrow">
              HOLE {num(index + 1)} &nbsp;·&nbsp; {hole.name}
            </div>
            <h1 id="heading">{result(hud.strokes, hole.par)}</h1>
            <p>
              {hud.strokes} {hud.strokes === 1 ? "stroke" : "strokes"} &nbsp; · &nbsp; Par {hole.par} &nbsp; ·
              &nbsp; {relative(hud.strokes - hole.par)}
            </p>
            {best && <p className="record">★ Personal best ★</p>}
            {scores[index] !== hud.strokes && <p>First finish on your card &nbsp; {scores[index]}</p>}
            <button className="primary" autoFocus onClick={next}>
              {done ? "View scorecard" : "Next hole"}
            </button>
            <button className="text" onClick={() => start(index)}>
              Retry hole
            </button>
          </>
        ) : panel === "help" ? (
          <>
            <h1 id="heading">How to play</h1>
            <section>
              <p>
                Pull back anywhere on the course. The dots show the first part of your shot. Release to putt,
                or return to the starting point to cancel.
              </p>
              <p>
                Tap or press Space once while the ball rolls to apply backspin and cut your speed in half.
              </p>
              <p>
                Bank off grass and timber. Sand grabs the ball, ice carries it farther, and water adds a
                stroke. A fast putt can skip over the cup.
              </p>
              <p>
                Use the left and right arrows to aim, up and down to set power, and Space to shoot. Hold Shift
                for fine control. Esc cancels.
              </p>
              <p>
                Your first finish counts toward the round. Retry any hole for a personal best. Turn on the
                ghost to replay your best on the green.
              </p>
            </section>
            <button className="primary" onClick={() => setPanel(null)}>
              Resume
            </button>
          </>
        ) : (
          panel && (
            <>
              <div className="eyebrow">MEGA GOLF</div>
              <h1 id="heading">{panel === "round" ? "Round complete!" : "Scorecard"}</h1>
              <div className="total">
                {scores.filter((n) => n !== null).length} / {HOLES.length} holes &nbsp; · &nbsp; {total}{" "}
                {total === 1 ? "stroke" : "strokes"} ({relative(delta)})
              </div>
              <div className="table">
                <div className="row labels">
                  <span>CHOOSE HOLE</span>
                  <span>PAR</span>
                  <span>ROUND</span>
                  <span>BEST</span>
                </div>
                {HOLES.map((h, i) => (
                  <button
                    key={h.name}
                    className={`row ${index === i ? "current" : ""}`}
                    onClick={() => start(i)}
                  >
                    <span>
                      {num(i + 1)} {h.name}
                    </span>
                    <span>{h.par}</span>
                    <span>{scores[i] ?? "–"}</span>
                    <span>{loadBest(store, h.name)?.strokes ?? "–"}</span>
                  </button>
                ))}
              </div>
              {panel === "menu" && (
                <div className="extras">
                  <button className="text" onClick={() => setPanel("help")}>
                    How to play
                  </button>
                  <button className="text" aria-pressed={ghost} onClick={() => setGhost((g) => !g)}>
                    Best ghost {ghost ? "ON" : "OFF"}
                  </button>
                </div>
              )}
              {panel === "round" ? (
                <button
                  className="primary"
                  onClick={() => {
                    setScores(empty());
                    start(0);
                  }}
                >
                  New round
                </button>
              ) : (
                <button className="primary" onClick={resume}>
                  Resume
                </button>
              )}
            </>
          )
        )}
      </dialog>
    </main>
  );
}
