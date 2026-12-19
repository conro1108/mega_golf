import {
  createGame,
  maxPowerForLie,
  powerForDrag,
  stepGame,
  strike,
  type Game,
  type Impact,
} from "./engine/game";
import type { MaterialId, Shot } from "./engine/world";
import { STEP_MS } from "./engine/units";
import { scene, type Frame, type Trail } from "./render/draw";
import { fitCanvas, type View } from "./render/view";
import { HOLES } from "./holes";
import type { Sound } from "./audio";

export interface Snapshot {
  strokes: number;
  power: number | null;
  rolling: boolean;
  lie: MaterialId;
  message: string;
}

interface Hooks {
  snapshot(s: Snapshot): void;
  holed(strokes: number, shots: readonly Shot[]): void;
}

const feedback: Partial<Record<Impact, string>> = {
  spin: "Backspin!",
  splash: "Splash!  +1 stroke",
  boost: "Speed boost!",
  warp: "Tunnel jump!",
  checkpoint: "Checkpoint!",
  rim: "Too fast!",
};

// Sample a private simulation by distance so the guide follows actual banks,
// drag, and portals. Limit its reach so long combinations still take skill.
export function preview(game: Game, shot: Shot): Trail {
  const sim = createGame(game.hole);
  const p = game.ball.position;
  sim.ball.position = { ...p };
  sim.safe = { ...p };
  sim.groundMaterial = game.groundMaterial;
  sim.inPortal = game.inPortal;
  sim.checkpointsHit = [...game.checkpointsHit];
  const path: Trail = [];
  strike(sim, shot);
  let last = p;
  while (sim.state === "moving" && path.length < 21) {
    stepGame(sim);
    if (sim.splash) return [...path, sim.splash];
    const q = sim.ball.position;
    if (Math.hypot(q.x - last.x, q.y - last.y) > 14) {
      last = { ...q };
      path.push(last);
    }
  }
  path.push(sim.state === "moving" ? null : { ...sim.ball.position });
  return path;
}

export class PlaySession {
  private ctx: CanvasRenderingContext2D;
  private game: Game;
  private view!: View;
  private paint!: ReturnType<typeof scene>;
  private shots: Shot[] = [];
  private ghost?: { game: Game; shots: readonly Shot[]; next: number };
  private frame: Frame = { time: 0, trail: [], aim: [], sink: 0 };
  private drag?: { id: number; x: number; y: number };
  private angle = 0;
  private pull: number | null = null;
  private paused = false;
  private lastTick = 0;
  private elapsed = 0;
  private message = "";
  private messageUntil = 0;
  private done = false;
  private last?: Snapshot;
  private raf = 0;
  private events = new AbortController();
  private reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(
    private canvas: HTMLCanvasElement,
    private index: number,
    private sound: Sound,
    private hooks: Hooks,
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.game = createGame(HOLES[index]);
    const opts = { signal: this.events.signal };
    canvas.addEventListener("pointerdown", this.down, opts);
    canvas.addEventListener("pointermove", this.move, opts);
    canvas.addEventListener("pointerup", this.up, opts);
    canvas.addEventListener("lostpointercapture", this.cancelPointer, opts);
    canvas.addEventListener("pointercancel", this.cancelPointer, opts);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault(), opts);
    window.addEventListener("resize", this.resize, opts);
    window.addEventListener("blur", this.cancel, opts);
    window.addEventListener("keydown", this.key, opts);
    this.resize();
    this.raf = requestAnimationFrame(this.animate);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.events.abort();
  }

  pause(value: boolean) {
    this.paused = value;
    this.lastTick = 0;
    if (value) this.cancel();
  }

  setGhost(shots?: readonly Shot[]) {
    this.ghost = shots?.length ? { game: createGame(this.game.hole), shots, next: 0 } : undefined;
    this.frame.ghost = undefined;
  }

  private resize = () => {
    this.cancel();
    this.view = fitCanvas(this.canvas, this.game.hole);
    this.paint = scene(this.view, this.index);
    this.paint(this.ctx, this.game, this.frame);
  };

  private spin() {
    const game = this.game;
    if (game.state !== "moving" || game.spinAt !== undefined) return;
    game.spinAt = game.steps;
    this.shots[this.shots.length - 1].spinAt = game.steps;
  }

  private down = (e: PointerEvent) => {
    if (this.paused || this.drag || !e.isPrimary || e.button !== 0) return;
    if (this.game.state !== "resting") return this.spin();
    e.preventDefault();
    this.canvas.focus({ preventScroll: true });
    this.sound.unlock();
    this.canvas.setPointerCapture(e.pointerId);
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    this.aim(0, 0);
  };

  private move = (e: PointerEvent) => {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    const dx = this.drag.x - e.clientX,
      dy = this.drag.y - e.clientY;
    const max = Math.max(110, Math.min(200, innerHeight * 0.24, innerWidth * 0.39));
    const fraction = Math.max(0, (Math.hypot(dx, dy) - 6) / max);
    // A little extra precision close to the ball.
    this.aim(this.view.angle(dx, dy), Math.min(1, fraction ** 1.32));
  };

  private up = (e: PointerEvent) => {
    if (e.pointerId !== this.drag?.id) return;
    this.move(e);
    this.fire();
  };

  private cancelPointer = (e: PointerEvent) => {
    if (e.pointerId === this.drag?.id) this.cancel();
  };

  private cancel = () => {
    this.drag = undefined;
    this.pull = null;
    this.frame.aim = [];
    this.publish();
  };

  private key = (e: KeyboardEvent) => {
    if (this.paused || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape") return this.cancel();
    if (this.drag || (e.target instanceof HTMLButtonElement && !e.key.startsWith("Arrow"))) return;
    if (this.game.state !== "resting") {
      if (e.key === " " && !e.repeat) this.spin();
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Enter", "Escape"].includes(e.key)) return;
    e.preventDefault();
    this.sound.unlock();
    this.canvas.focus({ preventScroll: true });
    if (e.key === " " || e.key === "Enter") {
      if (this.pull !== null && !e.repeat) this.fire();
      return;
    }
    const p = this.game.ball.position;
    const [cx, cy] = this.game.hole.cup;
    let angle = this.pull === null ? Math.atan2(cy - p.y, cx - p.x) : this.angle;
    let power = this.pull ?? 0.38;
    const turn = e.shiftKey ? 0.004 : 0.036;
    if (e.key === "ArrowLeft") angle -= turn;
    if (e.key === "ArrowRight") angle += turn;
    if (e.key === "ArrowUp") power += e.shiftKey ? 0.005 : 0.025;
    if (e.key === "ArrowDown") power -= e.shiftKey ? 0.005 : 0.025;
    this.aim(angle, Math.min(1, Math.max(0.005, power)));
  };

  private shot(): Shot {
    return {
      angle: this.angle,
      power: powerForDrag(this.pull ?? 0, maxPowerForLie(this.game.groundMaterial)),
    };
  }

  private aim(angle: number, pull: number) {
    this.angle = angle;
    this.pull = pull;
    this.frame.aim = pull > 0 ? preview(this.game, this.shot()) : [];
    this.publish();
  }

  private fire() {
    if (this.pull && this.pull > 0.001 && this.game.state === "resting") {
      const shot = this.shot();
      this.shots.push(shot);
      strike(this.game, shot);
      this.message = "";
      this.sound.play("putt");
    }
    this.cancel();
  }

  private publish() {
    const next: Snapshot = {
      strokes: this.game.strokes,
      power: this.pull === null ? null : Math.round(this.pull * 100),
      rolling: this.game.state === "moving",
      lie: this.game.groundMaterial,
      message:
        this.message || (this.game.state === "moving" && this.game.spinAt !== undefined ? "Backspin" : ""),
    };
    if (!this.last || (Object.keys(next) as (keyof Snapshot)[]).some((k) => this.last![k] !== next[k])) {
      this.last = next;
      this.hooks.snapshot(next);
    }
  }

  private step() {
    const ghost = this.ghost;
    if (ghost) {
      if (ghost.game.state === "resting" && ghost.next < ghost.shots.length)
        strike(ghost.game, ghost.shots[ghost.next++]);
      stepGame(ghost.game);
      this.frame.ghost = ghost.game.state === "moving" ? ghost.game.ball.position : undefined;
    }
    const g = this.game;
    if (g.state !== "moving") return;
    stepGame(g);
    if (g.impact) {
      const impact = g.impact;
      this.sound.play(impact);
      this.frame.effect = {
        point: { ...(g.splash ?? g.ball.position) },
        age: 0,
        color: impact === "splash" ? "#54eaff" : "#ffe952",
      };
      if (impact === "warp" || impact === "splash") this.frame.trail = [];
      if (feedback[impact]) {
        this.message = feedback[impact]!;
        this.messageUntil = this.frame.time + 1.2;
      }
    }
    if (this.game.state === "holed") {
      this.sound.play("cup");
      this.frame.effect = { point: { ...g.ball.position }, age: 0, color: "#ffde3e" };
    }
  }

  private animate = (now: number) => {
    this.raf = requestAnimationFrame(this.animate);
    if (this.paused) return;
    const dt = this.lastTick ? Math.min(60, now - this.lastTick) : 0;
    this.lastTick = now;
    const f = this.frame,
      g = this.game;
    f.time += dt / 1000;
    this.elapsed += dt;
    while (this.elapsed >= STEP_MS) {
      this.elapsed -= STEP_MS;
      this.step();
    }
    if (f.effect && (f.effect.age += dt / 1000) > 0.33) f.effect = undefined;
    if (f.time > this.messageUntil) this.message = "";
    if (g.state === "moving") f.trail.push({ ...g.ball.position });
    if (f.trail.length > 10 || g.state !== "moving") f.trail.shift();
    if (g.state === "holed") {
      f.sink += dt / 390;
      if (!this.done && f.sink > 1.55) {
        this.done = true;
        this.hooks.holed(g.strokes, this.shots);
      }
    }
    this.publish();
    this.paint(this.ctx, g, { ...f, time: this.reduced ? 0 : f.time, sink: Math.min(1, f.sink) });
  };
}
