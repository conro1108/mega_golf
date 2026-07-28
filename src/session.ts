/**
 * The play surface: canvas sizing, pointer input, camera, and the render loop.
 *
 * This is deliberately *not* React. Matter's `Runner` drives physics on its own
 * clock and the frame redraws whatever it did — sixty updates a second, none of
 * which any component wants to re-render on. So React owns the shell (which
 * screen you're on, the scorecard, the HUD numbers) and this owns the frame,
 * with `onSnapshot` as the narrow bridge between them: it fires only when a
 * value the HUD actually shows has changed.
 */

import {
  createGame,
  destroyGame,
  maxPowerForLie,
  pauseGame,
  powerForDrag,
  runGame,
  strike,
  type Game,
} from "./engine/game";
import type { Hole, MaterialId, Shot } from "./engine/world";
import { draw, drawAim, SINK_FRAMES } from "./render/draw";
import { VIEW, cameraAxis, cameraFocus, fitCanvas, overviewZoom, wholeHoleZoom } from "./render/view";

const MAX_DRAG = 70;
/** Minimum drag to register as a shot at all — small enough to allow a real gentle tap-in. */
const MIN_POWER = 6;

/** Everything the React shell needs to know about a hole in progress. */
export interface Snapshot {
  strokes: number;
  holed: boolean;
  /** The lie the next shot plays from; a sand lie caps power. */
  lie: MaterialId;
}

export interface SessionHooks {
  onSnapshot(s: Snapshot): void;
  /** Fired once, the moment the ball drops, with the shots that got it there. */
  onHoled(strokes: number, shots: readonly Shot[]): void;
}

export class PlaySession {
  private ctx: CanvasRenderingContext2D;
  private game: Game | null = null;
  private ghost: { game: Game; shots: readonly Shot[]; next: number } | null = null;

  private scale = 1;
  private camX = 0;
  private camY = 0;
  // A hole is read as a room rather than chased into with a follow camera, so
  // the zoom is whatever fits it — down to the legibility floor in `view.ts`,
  // past which it stops zooming out and the camera starts moving instead.
  private zoom = 1;
  /** The zoom the ball is watched at: `overviewZoom`, this screen, this hole. */
  private playZoom = 1;
  /**
   * The zoom the *shot* is aimed at. On a screen big enough to hold the hole
   * these are the same number and nothing moves. Where they aren't, pulling
   * back pulls the camera out to the whole room and releasing settles it back
   * in: a shot is chosen against the layout and watched up close, and neither
   * half has to be given up to fix the other.
   */
  private aimZoom = 1;

  private dragging = false;
  private dragStart = { x: 0, y: 0 };
  private aimAngle = 0;
  private aimPower = 0;

  private holedFrames = 0;
  private reported = false;
  private last: Snapshot = { strokes: 0, holed: false, lie: "green" };
  private raf = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private hooks: SessionHooks,
  ) {
    this.ctx = canvas.getContext("2d")!;
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onRelease);
    canvas.addEventListener("pointercancel", this.onRelease);
    window.addEventListener("resize", this.resize);
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onRelease);
    this.canvas.removeEventListener("pointercancel", this.onRelease);
    this.clearGames();
  }

  private clearGames(): void {
    if (this.game) destroyGame(this.game);
    if (this.ghost) destroyGame(this.ghost.game);
    this.game = null;
    this.ghost = null;
  }

  /** Open a hole, optionally with a past best run to replay as a ghost. */
  load(hole: Hole, ghostShots: readonly Shot[] | null): void {
    this.clearGames();
    this.game = createGame(hole);
    runGame(this.game);

    if (ghostShots && ghostShots.length > 0) {
      const g = createGame(hole);
      runGame(g);
      this.ghost = { game: g, shots: ghostShots, next: 0 };
    }

    this.shots = [];
    this.holedFrames = 0;
    this.reported = false;
    this.setZooms(hole);
    this.zoom = this.playZoom;
    this.dragging = false;
    this.aimPower = 0;
    this.updateCamera(true);
    this.publish();
  }

  /** Shots taken this attempt, recorded so a new best can be replayed later. */
  private shots: Shot[] = [];

  /** Stop stepping physics — used while the shell is showing another screen. */
  pause(): void {
    if (this.game) pauseGame(this.game);
    if (this.ghost) pauseGame(this.ghost.game);
  }

  private publish(): void {
    if (!this.game) return;
    const next: Snapshot = {
      strokes: this.game.strokes,
      holed: this.game.state === "holed",
      lie: this.game.groundMaterial,
    };
    if (
      next.strokes !== this.last.strokes ||
      next.holed !== this.last.holed ||
      next.lie !== this.last.lie
    ) {
      this.last = next;
      this.hooks.onSnapshot(next);
    }
  }

  private currentMaxPower(): number {
    return maxPowerForLie(this.game?.groundMaterial);
  }

  private resize = (): void => {
    const prevW = VIEW.w;
    const prevH = VIEW.h;
    this.scale = fitCanvas(this.canvas, this.ctx);
    // Mobile browsers fire `resize` every time the URL bar collapses; snapping
    // the camera on each of those would be a visible lurch mid-shot. The zoom
    // has to be recomputed with it: the viewport took a new shape, so what
    // fits the hole changed.
    if (this.game && (VIEW.w !== prevW || VIEW.h !== prevH)) {
      this.setZooms(this.game.hole);
      this.zoom = this.dragging ? this.aimZoom : this.playZoom;
      this.updateCamera(true);
    }
  };

  private setZooms(hole: Hole): void {
    this.playZoom = overviewZoom(hole, this.scale);
    this.aimZoom = wholeHoleZoom(hole);
  }

  private updateCamera(snap: boolean): void {
    if (!this.game) return;
    const p = this.game.ball.position;
    const [cupX, cupY] = this.game.hole.cup;
    // At this zoom one screen covers `VIEW.w / zoom` world units — the camera
    // has to clamp against that, or a hole that fits pins itself to a corner.
    const spanX = VIEW.w / this.zoom;
    const spanY = VIEW.h / this.zoom;
    const targetX = cameraAxis(cameraFocus(p.x, cupX, spanX), this.game.hole.width, spanX);
    const targetY = cameraAxis(cameraFocus(p.y, cupY, spanY), this.game.hole.height, spanY);
    if (snap) {
      this.camX = targetX;
      this.camY = targetY;
    } else {
      this.camX += (targetX - this.camX) * 0.12;
      this.camY += (targetY - this.camY) * 0.12;
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.game) return;
    e.preventDefault();
    if (this.game.state !== "resting") return;
    this.dragging = true;
    this.dragStart = { x: e.clientX, y: e.clientY };
    this.aimPower = 0;
    this.canvas.setPointerCapture(e.pointerId);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging) return;
    // Pull back away from the intended direction, slingshot style.
    const dx = (this.dragStart.x - e.clientX) / this.scale;
    const dy = (this.dragStart.y - e.clientY) / this.scale;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.001) {
      this.aimPower = 0;
      return;
    }
    this.aimAngle = Math.atan2(dy, dx);
    this.aimPower = powerForDrag(len / MAX_DRAG, this.currentMaxPower());
  };

  private onRelease = (): void => {
    if (!this.dragging || !this.game) return;
    this.dragging = false;
    if (this.aimPower < MIN_POWER) return;
    const shot: Shot = { angle: this.aimAngle, power: this.aimPower };
    this.shots.push(shot);
    strike(this.game, shot);
    this.aimPower = 0;
    this.publish();
  };

  private advanceGhost(): void {
    const g = this.ghost;
    if (!g) return;
    if (g.game.state === "resting" && g.next < g.shots.length) {
      strike(g.game, g.shots[g.next]);
      g.next += 1;
    }
  }

  private frame = (): void => {
    this.raf = requestAnimationFrame(this.frame);
    const game = this.game;
    if (!game) return;

    this.advanceGhost();

    // Ease between the aiming and watching zooms rather than cutting: a cut
    // costs you the moment you'd use to re-find the ball.
    const wanted = this.dragging ? this.aimZoom : this.playZoom;
    this.zoom += (wanted - this.zoom) * 0.16;
    if (Math.abs(wanted - this.zoom) < 0.002) this.zoom = wanted;

    this.updateCamera(false);

    if (game.state === "holed") {
      if (!this.reported) {
        this.reported = true;
        this.hooks.onHoled(game.strokes, this.shots);
      }
      if (this.holedFrames < SINK_FRAMES) this.holedFrames += 1;
    }
    this.publish();

    draw(
      this.ctx,
      game,
      this.camX,
      this.camY,
      this.ghost ? this.ghost.game.ball.position : null,
      this.holedFrames / SINK_FRAMES,
      this.zoom,
    );
    if (this.dragging && this.aimPower > 0) {
      drawAim(
        this.ctx,
        game,
        this.camX,
        this.camY,
        this.aimAngle,
        this.aimPower,
        this.currentMaxPower(),
        this.zoom,
      );
    }
  };
}
