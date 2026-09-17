import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

type Vec = { x: number; y: number };
type Phase = 'ready' | 'playing' | 'paused' | 'over';
type SpriteKey = 'bg' | 'food' | 'head' | 'body';

type GameSnapshot = {
  snake: Vec[];
  direction: Vec;
  nextDirection: Vec;
  food: Vec;
  score: number;
  phase: Phase;
  speed: number;
  camera: Vec;
};

type UiState = {
  score: number;
  phase: Phase;
};

const GRID_SIZE = 60;
const MAP_SIZE = 3000;
const INITIAL_SPEED = 200;
const SPEED_INCREASE = 0.99;
const SWIPE_THRESHOLD = 28;

/** Files in public/ — referenced as site-root paths. Never use CDN URLs. */
const ASSETS = {
  bg: '/bg-grid.jpg',
  food: '/food.png',
  head: '/snake-head.png',
  body: '/snake-body.png',
  bgm: '/Cyber_Serpent_EX_Main_BGM_2025-12-03T100315.mp3',
} as const;

const HEAD_SIZE = GRID_SIZE * 1.35;
const BODY_SIZE = GRID_SIZE * 1.08;
const FOOD_SIZE = GRID_SIZE * 1.3;

function angleFromDir(dir: Vec): number {
  if (dir.x === 1) return 0;
  if (dir.x === -1) return Math.PI;
  if (dir.y === 1) return Math.PI / 2;
  return -Math.PI / 2;
}

function generateFood(snake: Vec[]): Vec {
  const cols = MAP_SIZE / GRID_SIZE;
  let food: Vec = { x: 0, y: 0 };
  for (let attempt = 0; attempt < 200; attempt++) {
    food = {
      x: Math.floor(Math.random() * cols) * GRID_SIZE,
      y: Math.floor(Math.random() * cols) * GRID_SIZE,
    };
    if (!snake.some((segment) => segment.x === food.x && segment.y === food.y)) {
      return food;
    }
  }
  return food;
}

function createInitialSnake(): Vec[] {
  const origin = MAP_SIZE / 2;
  return [
    { x: origin, y: origin },
    { x: origin - GRID_SIZE, y: origin },
    { x: origin - GRID_SIZE * 2, y: origin },
  ];
}

function clampCamera(head: Vec, viewW: number, viewH: number): Vec {
  if (viewW <= 0 || viewH <= 0) return { x: 0, y: 0 };

  let x = head.x - viewW / 2;
  let y = head.y - viewH / 2;

  if (viewW >= MAP_SIZE) {
    x = (MAP_SIZE - viewW) / 2;
  } else {
    x = Math.max(0, Math.min(x, MAP_SIZE - viewW));
  }

  if (viewH >= MAP_SIZE) {
    y = (MAP_SIZE - viewH) / 2;
  } else {
    y = Math.max(0, Math.min(y, MAP_SIZE - viewH));
  }

  return { x, y };
}

function createInitialGame(viewW = 0, viewH = 0): GameSnapshot {
  const snake = createInitialSnake();
  return {
    snake,
    direction: { x: 1, y: 0 },
    nextDirection: { x: 1, y: 0 },
    food: generateFood(snake),
    score: 0,
    phase: 'ready',
    speed: INITIAL_SPEED,
    camera: clampCamera(snake[0], viewW, viewH),
  };
}

function loadOptionalImage(src: string): Promise<HTMLImageElement | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(undefined);
    img.src = src;
  });
}

function turnFromSwipe(direction: Vec, dx: number, dy: number): Vec | null {
  if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) {
    return null;
  }

  if (Math.abs(dx) > Math.abs(dy)) {
    if (dx > 0 && direction.x === 0) return { x: 1, y: 0 };
    if (dx < 0 && direction.x === 0) return { x: -1, y: 0 };
  } else {
    if (dy > 0 && direction.y === 0) return { x: 0, y: 1 };
    if (dy < 0 && direction.y === 0) return { x: 0, y: -1 };
  }

  return null;
}

function drawFallbackOrb(
  ctx: CanvasRenderingContext2D,
  radius: number,
  fill: string,
  glow: string
) {
  ctx.save();
  ctx.shadowColor = glow;
  ctx.shadowBlur = 18;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSprite(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | undefined,
  x: number,
  y: number,
  size: number,
  angle: number,
  fallback: () => void
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (image) {
    ctx.drawImage(image, -size / 2, -size / 2, size, size);
  } else {
    fallback();
  }
  ctx.restore();
}

export default function CyberSnake() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<GameSnapshot>(createInitialGame());
  const imagesRef = useRef<Partial<Record<SpriteKey, HTMLImageElement>>>({});
  const viewRef = useRef({ w: 0, h: 0, dpr: 1 });
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const uiSyncRef = useRef<UiState>({ score: 0, phase: 'ready' });

  const [ui, setUi] = useState<UiState>({ score: 0, phase: 'ready' });

  const syncUi = useCallback(() => {
    const next = {
      score: gameRef.current.score,
      phase: gameRef.current.phase,
    };
    if (
      next.score === uiSyncRef.current.score &&
      next.phase === uiSyncRef.current.phase
    ) {
      return;
    }
    uiSyncRef.current = next;
    setUi(next);
  }, []);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));

    viewRef.current = { w, h, dpr };
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const head = gameRef.current.snake[0];
    gameRef.current.camera = clampCamera(head, w, h);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const [bg, food, head, body] = await Promise.all([
        loadOptionalImage(ASSETS.bg),
        loadOptionalImage(ASSETS.food),
        loadOptionalImage(ASSETS.head),
        loadOptionalImage(ASSETS.body),
      ]);

      if (cancelled) return;

      const next: Partial<Record<SpriteKey, HTMLImageElement>> = {};
      if (bg) next.bg = bg;
      if (food) next.food = food;
      if (head) next.head = head;
      if (body) next.body = body;
      imagesRef.current = next;
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const audio = new Audio(ASSETS.bgm);
    audio.loop = true;
    audio.volume = 0.4;
    audio.preload = 'auto';
    const handleError = () => {
      // Missing BGM is expected until the file is added to public/.
    };
    audio.addEventListener('error', handleError);
    audioRef.current = audio;

    return () => {
      audio.pause();
      audio.removeEventListener('error', handleError);
      audioRef.current = null;
    };
  }, []);

  const playBgm = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    void audio.play().catch(() => {
      // Autoplay / missing file — fail quietly.
    });
  }, []);

  const pauseBgm = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const startGame = useCallback(() => {
    const g = gameRef.current;
    if (g.phase === 'over') {
      gameRef.current = createInitialGame(viewRef.current.w, viewRef.current.h);
    }
    gameRef.current.phase = 'playing';
    playBgm();
    syncUi();
  }, [playBgm, syncUi]);

  const pauseGame = useCallback(() => {
    if (gameRef.current.phase !== 'playing') return;
    gameRef.current.phase = 'paused';
    pauseBgm();
    syncUi();
  }, [pauseBgm, syncUi]);

  const resumeGame = useCallback(() => {
    if (gameRef.current.phase !== 'paused') return;
    gameRef.current.phase = 'playing';
    playBgm();
    syncUi();
  }, [playBgm, syncUi]);

  const resetGame = useCallback(() => {
    gameRef.current = createInitialGame(viewRef.current.w, viewRef.current.h);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    syncUi();
  }, [syncUi]);

  const queueDirection = useCallback((next: Vec) => {
    const g = gameRef.current;
    if (g.phase !== 'playing') return;
    // Reject 180° turns against the committed heading so the snake cannot
    // fold into itself in a single tick.
    if (next.x === -g.direction.x && next.y === -g.direction.y) return;
    if (next.x === 0 && next.y === 0) return;
    g.nextDirection = next;
  }, []);

  const tick = useCallback(() => {
    const g = gameRef.current;
    if (g.phase !== 'playing') return;

    const direction = g.nextDirection;
    const head = g.snake[0];
    const newHead = {
      x: head.x + direction.x * GRID_SIZE,
      y: head.y + direction.y * GRID_SIZE,
    };

    if (
      newHead.x < 0 ||
      newHead.x >= MAP_SIZE ||
      newHead.y < 0 ||
      newHead.y >= MAP_SIZE
    ) {
      g.phase = 'over';
      pauseBgm();
      syncUi();
      return;
    }

    const growing = newHead.x === g.food.x && newHead.y === g.food.y;
    const body = growing ? g.snake : g.snake.slice(0, -1);
    if (body.some((segment) => segment.x === newHead.x && segment.y === newHead.y)) {
      g.phase = 'over';
      pauseBgm();
      syncUi();
      return;
    }

    const newSnake = [newHead, ...g.snake];
    if (!growing) {
      newSnake.pop();
    }

    g.snake = newSnake;
    g.direction = direction;
    if (growing) {
      g.food = generateFood(newSnake);
      g.score += 10;
      g.speed = Math.max(70, g.speed * SPEED_INCREASE);
    }
    g.camera = clampCamera(newHead, viewRef.current.w, viewRef.current.h);
    syncUi();
  }, [pauseBgm, syncUi]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const { w, h, dpr } = viewRef.current;
    if (w <= 0 || h <= 0) return;

    const g = gameRef.current;
    const images = imagesRef.current;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0a0e27';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(-g.camera.x, -g.camera.y);

    if (images.bg) {
      const pattern = ctx.createPattern(images.bg, 'repeat');
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);
      }
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, MAP_SIZE);
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.4, '#0f172a');
      grad.addColorStop(0.7, '#1d1340');
      grad.addColorStop(1, '#020617');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);
    }

    ctx.strokeStyle = 'rgba(0, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= MAP_SIZE; i += GRID_SIZE) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, MAP_SIZE);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(MAP_SIZE, i);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, MAP_SIZE - 4, MAP_SIZE - 4);

    drawSprite(
      ctx,
      images.food,
      g.food.x,
      g.food.y,
      FOOD_SIZE,
      0,
      () => drawFallbackOrb(ctx, FOOD_SIZE / 2.4, '#f59e0b', '#fb923c')
    );

    for (let index = g.snake.length - 1; index >= 0; index--) {
      const segment = g.snake[index];
      if (index === 0) {
        drawSprite(
          ctx,
          images.head,
          segment.x,
          segment.y,
          HEAD_SIZE,
          angleFromDir(g.direction),
          () => drawFallbackOrb(ctx, HEAD_SIZE / 2.6, '#22d3ee', '#67e8f9')
        );
      } else {
        const towardHead = g.snake[index - 1];
        const dir = {
          x: Math.sign(towardHead.x - segment.x),
          y: Math.sign(towardHead.y - segment.y),
        };
        drawSprite(
          ctx,
          images.body,
          segment.x,
          segment.y,
          BODY_SIZE,
          angleFromDir(dir.x === 0 && dir.y === 0 ? g.direction : dir),
          () => drawFallbackOrb(ctx, BODY_SIZE / 2.4, '#0891b2', '#22d3ee')
        );
      }
    }

    ctx.restore();
  }, []);

  useEffect(() => {
    resizeCanvas();
    const wrap = wrapRef.current;
    const observer =
      wrap && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => resizeCanvas())
        : null;
    if (wrap && observer) observer.observe(wrap);
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', resizeCanvas);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('orientationchange', resizeCanvas);
    };
  }, [resizeCanvas]);

  useEffect(() => {
    let raf = 0;
    let last = 0;

    const loop = (time: number) => {
      raf = requestAnimationFrame(loop);
      const g = gameRef.current;
      if (g.phase === 'playing') {
        if (last === 0) last = time;
        if (time - last >= g.speed) {
          last = time;
          tick();
        }
      } else {
        last = 0;
      }
      draw();
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [draw, tick]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const phase = gameRef.current.phase;

      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
      }

      if (key === 'enter') {
        if (phase === 'ready' || phase === 'over' || phase === 'paused') {
          if (phase === 'paused') resumeGame();
          else startGame();
        }
        return;
      }

      if (key === 'p' || key === ' ') {
        if (phase === 'playing') pauseGame();
        else if (phase === 'paused') resumeGame();
        else if (phase === 'ready' || phase === 'over') startGame();
        return;
      }

      if (phase !== 'playing') return;

      const { direction } = gameRef.current;
      if ((key === 'arrowup' || key === 'w') && direction.y === 0) {
        queueDirection({ x: 0, y: -1 });
      } else if ((key === 'arrowdown' || key === 's') && direction.y === 0) {
        queueDirection({ x: 0, y: 1 });
      } else if ((key === 'arrowleft' || key === 'a') && direction.x === 0) {
        queueDirection({ x: -1, y: 0 });
      } else if ((key === 'arrowright' || key === 'd') && direction.x === 0) {
        queueDirection({ x: 1, y: 0 });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pauseGame, queueDirection, resumeGame, startGame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onTouchMove = (event: TouchEvent) => {
      if (gameRef.current.phase !== 'playing') return;
      event.preventDefault();
      const start = pointerStartRef.current;
      const touch = event.touches[0];
      if (!start || !touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const next = turnFromSwipe(gameRef.current.direction, dx, dy);
      if (next) {
        queueDirection(next);
        pointerStartRef.current = { x: touch.clientX, y: touch.clientY };
      }
    };

    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => canvas.removeEventListener('touchmove', onTouchMove);
  }, [queueDirection]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    pointerStartRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!event.buttons && event.pointerType === 'mouse') return;
    const start = pointerStartRef.current;
    if (!start || gameRef.current.phase !== 'playing') return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const next = turnFromSwipe(gameRef.current.direction, dx, dy);
    if (next) {
      queueDirection(next);
      pointerStartRef.current = { x: event.clientX, y: event.clientY };
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || gameRef.current.phase !== 'playing') return;
    const next = turnFromSwipe(
      gameRef.current.direction,
      event.clientX - start.x,
      event.clientY - start.y
    );
    if (next) queueDirection(next);
  };

  const { phase, score } = ui;

  return (
    <div
      ref={wrapRef}
      className="relative h-dvh w-full overflow-hidden bg-slate-950 text-white"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerStartRef.current = null;
        }}
      />

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-cyan-950/90 via-cyan-950/55 to-transparent px-4 pb-6 pt-[max(0.6rem,env(safe-area-inset-top))]">
        <div className="mx-auto flex max-w-4xl items-end justify-between gap-3">
          <h1 className="text-lg font-bold tracking-[0.2em] text-cyan-300 drop-shadow-[0_0_8px_rgba(34,211,238,0.8)] sm:text-3xl">
            CYBER SNAKE
          </h1>
          <div className="text-xl font-bold text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)] sm:text-3xl">
            Score:{' '}
            <span className="text-cyan-300 tabular-nums">{score}</span>
          </div>
        </div>
      </header>

      <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-purple-950/90 via-purple-950/50 to-transparent px-4 pt-6 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-3">
          {phase !== 'playing' && phase !== 'paused' && (
            <button
              type="button"
              onClick={startGame}
              className="pointer-events-auto min-h-12 rounded-lg bg-green-600 px-6 py-3 text-base font-bold text-white transition-colors hover:bg-green-700"
            >
              ▶ Start
            </button>
          )}
          {phase === 'playing' && (
            <button
              type="button"
              onClick={pauseGame}
              className="pointer-events-auto min-h-12 rounded-lg bg-yellow-600 px-6 py-3 text-base font-bold text-white transition-colors hover:bg-yellow-700"
            >
              ⏸ Pause
            </button>
          )}
          {phase === 'paused' && (
            <button
              type="button"
              onClick={resumeGame}
              className="pointer-events-auto min-h-12 rounded-lg bg-green-600 px-6 py-3 text-base font-bold text-white transition-colors hover:bg-green-700"
            >
              ▶ Resume
            </button>
          )}
          <button
            type="button"
            onClick={resetGame}
            className="pointer-events-auto min-h-12 rounded-lg bg-red-600 px-6 py-3 text-base font-bold text-white transition-colors hover:bg-red-700"
          >
            ⟲ Reset
          </button>
        </div>
      </footer>

      {phase === 'over' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/75 px-4">
          <div className="w-full max-w-md rounded-lg border-2 border-cyan-400 bg-gradient-to-br from-cyan-900 to-purple-900 p-6 text-center sm:p-8">
            <h2 className="mb-3 text-3xl font-bold text-cyan-300 sm:text-4xl">
              GAME OVER
            </h2>
            <p className="mb-6 text-xl text-white sm:text-2xl">
              Final Score: <span className="tabular-nums text-cyan-300">{score}</span>
            </p>
            <button
              type="button"
              onClick={startGame}
              className="rounded-lg bg-cyan-500 px-8 py-3 text-lg font-bold text-white transition-colors hover:bg-cyan-600"
            >
              Play Again
            </button>
          </div>
        </div>
      )}

      {phase === 'ready' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/75 px-4">
          <div className="w-full max-w-md rounded-lg border-2 border-cyan-400 bg-gradient-to-br from-cyan-900 to-purple-900 p-6 text-center sm:p-8">
            <h2 className="mb-3 text-3xl font-bold text-cyan-300 sm:text-4xl">
              CYBER SNAKE
            </h2>
            <p className="mb-6 text-base text-white sm:text-lg">
              Use arrow keys / WASD or swipe to steer
            </p>
            <button
              type="button"
              onClick={startGame}
              className="rounded-lg bg-cyan-500 px-8 py-3 text-lg font-bold text-white transition-colors hover:bg-cyan-600"
            >
              Start Game
            </button>
          </div>
        </div>
      )}

      {phase === 'paused' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-md rounded-lg border-2 border-cyan-400 bg-gradient-to-br from-cyan-900 to-purple-900 p-6 text-center sm:p-8">
            <h2 className="mb-3 text-3xl font-bold text-cyan-300 sm:text-4xl">
              PAUSED
            </h2>
            <p className="mb-6 text-base text-white sm:text-lg">
              Swipe or use arrow keys when you resume
            </p>
            <button
              type="button"
              onClick={resumeGame}
              className="rounded-lg bg-cyan-500 px-8 py-3 text-lg font-bold text-white transition-colors hover:bg-cyan-600"
            >
              Resume
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
