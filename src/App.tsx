import React, { useRef, useEffect, useState, useCallback } from 'react';

// ===== Types =====
interface Point {
  x: number;
  y: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  decay: number;
  size: number;
  color: string;
}

type Difficulty = 'easy' | 'medium' | 'hard';
type GameState = 'idle' | 'running' | 'paused' | 'gameover';

// ===== Constants =====
const TILE_COUNT = 20;
const SPEEDS: Record<Difficulty, number> = { easy: 130, medium: 85, hard: 55 };

// ===== Main Component =====
export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const gameLoopRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const accumulatorRef = useRef<number>(0);

  // Game state refs (for performance in game loop)
  const snakeRef = useRef<Point[]>([]);
  const directionRef = useRef<Point>({ x: 1, y: 0 });
  const nextDirectionRef = useRef<Point>({ x: 1, y: 0 });
  const foodRef = useRef<Point>({ x: 10, y: 10 });
  const particlesRef = useRef<Particle[]>([]);
  const foodPulseRef = useRef<number>(0);
  const cellSizeRef = useRef<number>(20);

  // React state for UI
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => parseInt(localStorage.getItem('snakeHighScore') ?? '0') || 0);
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [gameState, setGameState] = useState<GameState>('idle');
  const [scoreBump, setScoreBump] = useState(false);
  const [flashBoard, setFlashBoard] = useState(false);

  // Touch tracking
  const touchStartRef = useRef({ x: 0, y: 0, time: 0 });

  // Ref for game state (needed in game loop to avoid stale closures)
  const gameStateRef = useRef<GameState>('idle');
  const difficultyRef = useRef<Difficulty>('easy');
  const highScoreRef = useRef<number>(0);

  // Keep refs in sync
  useEffect(() => { gameStateRef.current = gameState; }, [gameState]);
  useEffect(() => { difficultyRef.current = difficulty; }, [difficulty]);
  useEffect(() => { highScoreRef.current = highScore; }, [highScore]);

  // ===== Canvas Setup =====
  const setupCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    const size = wrapper.clientWidth;
    canvas.width = size;
    canvas.height = size;
    cellSizeRef.current = size / TILE_COUNT;
  }, []);

  // ===== Food Spawning =====
  const spawnFood = useCallback(() => {
    const snake = snakeRef.current;
    let newFood: Point;
    do {
      newFood = {
        x: Math.floor(Math.random() * TILE_COUNT),
        y: Math.floor(Math.random() * TILE_COUNT)
      };
    } while (snake.some(seg => seg.x === newFood.x && seg.y === newFood.y));
    foodRef.current = newFood;
  }, []);

  // ===== Particles =====
  const createParticles = useCallback((gridX: number, gridY: number) => {
    const cellSize = cellSizeRef.current;
    const count = 8;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 / count) * i;
      const speed = 2 + Math.random() * 3;
      particlesRef.current.push({
        x: gridX * cellSize + cellSize / 2,
        y: gridY * cellSize + cellSize / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: 0.02 + Math.random() * 0.02,
        size: 3 + Math.random() * 3,
        color: Math.random() > 0.5 ? '#00e676' : '#ff5252'
      });
    }
  }, []);

  const updateParticles = useCallback(() => {
    particlesRef.current = particlesRef.current.filter(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.95;
      p.vy *= 0.95;
      p.life -= p.decay;
      return p.life > 0;
    });
  }, []);

  // ===== Drawing =====
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cellSize = cellSizeRef.current;
    const size = canvas.width;
    const snake = snakeRef.current;
    const food = foodRef.current;
    const direction = directionRef.current;

    // Clear
    ctx.fillStyle = '#12122a';
    ctx.fillRect(0, 0, size, size);

    // Grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= TILE_COUNT; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cellSize, 0);
      ctx.lineTo(i * cellSize, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cellSize);
      ctx.lineTo(size, i * cellSize);
      ctx.stroke();
    }

    // Food
    const fx = food.x * cellSize + cellSize / 2;
    const fy = food.y * cellSize + cellSize / 2;
    const baseRadius = cellSize * 0.4;
    const pulseRadius = baseRadius + Math.sin(foodPulseRef.current) * 2;

    // Food glow
    const glow = ctx.createRadialGradient(fx, fy, 0, fx, fy, pulseRadius * 2);
    glow.addColorStop(0, 'rgba(255, 82, 82, 0.3)');
    glow.addColorStop(1, 'rgba(255, 82, 82, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(fx, fy, pulseRadius * 2, 0, Math.PI * 2);
    ctx.fill();

    // Food body
    const foodGrad = ctx.createRadialGradient(fx - 2, fy - 2, 0, fx, fy, pulseRadius);
    foodGrad.addColorStop(0, '#ff8a80');
    foodGrad.addColorStop(0.7, '#ff5252');
    foodGrad.addColorStop(1, '#d32f2f');
    ctx.fillStyle = foodGrad;
    ctx.beginPath();
    ctx.arc(fx, fy, pulseRadius, 0, Math.PI * 2);
    ctx.fill();

    // Food shine
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.arc(fx - pulseRadius * 0.3, fy - pulseRadius * 0.3, pulseRadius * 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Snake
    const padding = 1;
    snake.forEach((segment, index) => {
      const x = segment.x * cellSize + padding;
      const y = segment.y * cellSize + padding;
      const s = cellSize - padding * 2;

      if (index === 0) {
        // Head
        const headGrad = ctx.createLinearGradient(x, y, x + s, y + s);
        headGrad.addColorStop(0, '#69f0ae');
        headGrad.addColorStop(1, '#00e676');
        ctx.fillStyle = headGrad;
        ctx.beginPath();
        ctx.roundRect(x, y, s, s, 6);
        ctx.fill();

        // Eyes
        const cx = segment.x * cellSize + cellSize / 2;
        const cy = segment.y * cellSize + cellSize / 2;
        const eyeSize = cellSize * 0.12;
        const eyeOffset = cellSize * 0.2;

        let e1x: number, e1y: number, e2x: number, e2y: number;
        if (direction.x === 1) {
          e1x = cx + eyeOffset; e1y = cy - eyeOffset;
          e2x = cx + eyeOffset; e2y = cy + eyeOffset;
        } else if (direction.x === -1) {
          e1x = cx - eyeOffset; e1y = cy - eyeOffset;
          e2x = cx - eyeOffset; e2y = cy + eyeOffset;
        } else if (direction.y === -1) {
          e1x = cx - eyeOffset; e1y = cy - eyeOffset;
          e2x = cx + eyeOffset; e2y = cy - eyeOffset;
        } else {
          e1x = cx - eyeOffset; e1y = cy + eyeOffset;
          e2x = cx + eyeOffset; e2y = cy + eyeOffset;
        }

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(e1x, e1y, eyeSize * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(e2x, e2y, eyeSize * 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#1a1a2e';
        ctx.beginPath();
        ctx.arc(e1x + direction.x * 1, e1y + direction.y * 1, eyeSize, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(e2x + direction.x * 1, e2y + direction.y * 1, eyeSize, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Body
        const progress = index / snake.length;
        const alpha = 1 - progress * 0.4;
        const green = Math.floor(230 - progress * 60);

        ctx.fillStyle = `rgba(0, ${green}, ${Math.floor(100 + progress * 50)}, ${alpha})`;
        ctx.beginPath();
        ctx.roundRect(x + 1, y + 1, s - 2, s - 2, 4);
        ctx.fill();

        // Highlight
        ctx.fillStyle = `rgba(255, 255, 255, ${0.08 - progress * 0.06})`;
        ctx.beginPath();
        ctx.roundRect(x + 3, y + 3, s - 8, s / 2 - 2, 3);
        ctx.fill();
      }
    });

    // Particles
    particlesRef.current.forEach(p => {
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }, []);

  // ===== Game Logic =====
  const updateGameLogic = useCallback(() => {
    const snake = snakeRef.current;
    directionRef.current = { ...nextDirectionRef.current };
    const direction = directionRef.current;

    const head = snake[0];
    const newHead: Point = {
      x: head.x + direction.x,
      y: head.y + direction.y
    };

    // Wall collision
    if (newHead.x < 0 || newHead.x >= TILE_COUNT || newHead.y < 0 || newHead.y >= TILE_COUNT) {
      return 'gameover';
    }

    // Self collision
    if (snake.some(seg => seg.x === newHead.x && seg.y === newHead.y)) {
      return 'gameover';
    }

    snake.unshift(newHead);

    // Food check
    const food = foodRef.current;
    if (newHead.x === food.x && newHead.y === food.y) {
      createParticles(food.x, food.y);
      spawnFood();
      return 'food';
    } else {
      snake.pop();
      return 'moved';
    }
  }, [createParticles, spawnFood]);

  // ===== Game Over =====
  const handleGameOver = useCallback(() => {
    setGameState('gameover');
    gameStateRef.current = 'gameover';
    cancelAnimationFrame(gameLoopRef.current);

    setFlashBoard(true);
    setTimeout(() => setFlashBoard(false), 500);
  }, []);

  // ===== Game Loop =====
  const gameLoop = useCallback((timestamp: number) => {
    if (gameStateRef.current !== 'running') return;

    const deltaTime = timestamp - lastTimeRef.current;
    lastTimeRef.current = timestamp;
    accumulatorRef.current += deltaTime;

    const speed = SPEEDS[difficultyRef.current];

    while (accumulatorRef.current >= speed) {
      accumulatorRef.current -= speed;
      const result = updateGameLogic();

      if (result === 'gameover') {
        handleGameOver();
        return;
      }
      if (result === 'food') {
        setScore(prev => {
          const newScore = prev + 10;
          setScoreBump(true);
          setTimeout(() => setScoreBump(false), 300);
          if (newScore > highScoreRef.current) {
            setHighScore(newScore);
            localStorage.setItem('snakeHighScore', String(newScore));
          }
          return newScore;
        });
      }
    }

    foodPulseRef.current += 0.05;
    updateParticles();
    draw();

    gameLoopRef.current = requestAnimationFrame(gameLoop);
  }, [updateGameLogic, updateParticles, draw, handleGameOver]);

  // ===== Start Game =====
  const startGame = useCallback(() => {
    const mid = Math.floor(TILE_COUNT / 2);
    snakeRef.current = [
      { x: mid, y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid }
    ];
    directionRef.current = { x: 1, y: 0 };
    nextDirectionRef.current = { x: 1, y: 0 };
    particlesRef.current = [];
    setScore(0);
    spawnFood();

    setGameState('running');
    gameStateRef.current = 'running';
    lastTimeRef.current = performance.now();
    accumulatorRef.current = 0;
    gameLoopRef.current = requestAnimationFrame(gameLoop);
  }, [gameLoop, spawnFood]);

  // ===== Toggle Pause =====
  const togglePause = useCallback(() => {
    if (gameStateRef.current === 'running') {
      setGameState('paused');
      gameStateRef.current = 'paused';
      cancelAnimationFrame(gameLoopRef.current);
    } else if (gameStateRef.current === 'paused') {
      setGameState('running');
      gameStateRef.current = 'running';
      lastTimeRef.current = performance.now();
      accumulatorRef.current = 0;
      gameLoopRef.current = requestAnimationFrame(gameLoop);
    }
  }, [gameLoop]);

  // ===== Restart =====
  const restartGame = useCallback(() => {
    cancelAnimationFrame(gameLoopRef.current);
    startGame();
  }, [startGame]);

  // ===== Direction Change =====
  const changeDirection = useCallback((x: number, y: number) => {
    const dir = directionRef.current;
    if (dir.x === -x && dir.y === -y) return;
    if (dir.x === x && dir.y === y) return;
    nextDirectionRef.current = { x, y };
  }, []);

  // ===== Keyboard Handler =====
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();

      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key)) {
        e.preventDefault();
      }

      switch (key) {
        case 'arrowup': case 'w':
          changeDirection(0, -1);
          break;
        case 'arrowdown': case 's':
          changeDirection(0, 1);
          break;
        case 'arrowleft': case 'a':
          changeDirection(-1, 0);
          break;
        case 'arrowright': case 'd':
          changeDirection(1, 0);
          break;
        case ' ':
          if (gameState === 'idle' || gameState === 'gameover') {
            startGame();
          } else {
            togglePause();
          }
          break;
        case 'r':
          restartGame();
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [gameState, changeDirection, startGame, togglePause, restartGame]);

  // ===== Touch/Swipe Handler =====
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      const touch = e.touches[0];
      touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    };

    const handleTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      if (!e.changedTouches.length) return;

      const touch = e.changedTouches[0];
      const dx = touch.clientX - touchStartRef.current.x;
      const dy = touch.clientY - touchStartRef.current.y;
      const minDistance = 30;

      if (Math.max(Math.abs(dx), Math.abs(dy)) < minDistance) {
        if (gameState === 'idle' || gameState === 'gameover') {
          startGame();
        }
        return;
      }

      if (Math.abs(dx) > Math.abs(dy)) {
        changeDirection(dx > 0 ? 1 : -1, 0);
      } else {
        changeDirection(0, dy > 0 ? 1 : -1);
      }
    };

    canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
    canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    canvas.addEventListener('touchend', handleTouchEnd, { passive: false });

    return () => {
      canvas.removeEventListener('touchstart', handleTouchStart);
      canvas.removeEventListener('touchend', handleTouchEnd);
    };
  }, [gameState, changeDirection, startGame]);

  // ===== Auto-pause on tab switch =====
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && gameStateRef.current === 'running') {
        togglePause();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [togglePause]);

  // ===== Canvas Resize =====
  useEffect(() => {
    setupCanvas();
    const handleResize = () => {
      setupCanvas();
      if (gameState === 'idle' || gameState === 'gameover') {
        draw();
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [setupCanvas, gameState, draw]);

  // ===== Initial Draw =====
  useEffect(() => {
    setupCanvas();
    const mid = Math.floor(TILE_COUNT / 2);
    snakeRef.current = [
      { x: mid, y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid }
    ];
    foodRef.current = { x: 15, y: 10 };
    draw();
  }, [setupCanvas, draw]);

  // ===== D-Pad Handler =====
  const handleDPad = (dir: string) => {
    if (gameState !== 'running') return;
    switch (dir) {
      case 'up': changeDirection(0, -1); break;
      case 'down': changeDirection(0, 1); break;
      case 'left': changeDirection(-1, 0); break;
      case 'right': changeDirection(1, 0); break;
    }
  };

  // ===== Overlay Content =====
  const getOverlayContent = () => {
    if (gameState === 'idle') {
      return { icon: '🐍', title: 'Змейка', text: 'Нажмите «Старт» или пробел для начала игры', btn: '▶ Старт' };
    }
    if (gameState === 'gameover') {
      const isNewRecord = score > 0 && score >= highScore;
      return {
        icon: isNewRecord ? '🏆' : '💀',
        title: 'Игра окончена!',
        text: `Ваш счёт: ${score}${isNewRecord ? ' — Новый рекорд!' : ''}`,
        btn: '🔄 Играть снова'
      };
    }
    return { icon: '🐍', title: 'Змейка', text: '', btn: '▶ Старт' };
  };

  const overlay = getOverlayContent();

  return (
    <div className="w-full max-w-[520px] flex flex-col items-center gap-4">
      {/* Header */}
      <header className="w-full flex flex-col items-center gap-3">
        <h1 className="text-3xl font-extrabold bg-gradient-to-br from-[#00e676] to-[#69f0ae] bg-clip-text text-transparent">
          🐍 Змейка
        </h1>
        <div className="flex gap-4 w-full">
          <div className={`score-item current ${scoreBump ? 'animate-score-bump' : ''}`}>
            <span className="text-xs uppercase tracking-wider text-[var(--text-secondary)] font-semibold">Счёт</span>
            <span className="text-2xl font-extrabold tabular-nums">{score}</span>
          </div>
          <div className="score-item">
            <span className="text-xs uppercase tracking-wider text-[var(--text-secondary)] font-semibold">Рекорд</span>
            <span className="text-2xl font-extrabold tabular-nums">{highScore}</span>
          </div>
        </div>
      </header>

      {/* Controls Bar */}
      <div className="w-full flex flex-wrap gap-2.5 justify-between items-center">
        <div className="diff-selector">
          <button
            className={`diff-btn ${difficulty === 'easy' ? 'active' : ''}`}
            onClick={() => setDifficulty('easy')}
          >
            Легко
          </button>
          <button
            className={`diff-btn ${difficulty === 'medium' ? 'active' : ''}`}
            onClick={() => setDifficulty('medium')}
          >
            Средне
          </button>
          <button
            className={`diff-btn ${difficulty === 'hard' ? 'active' : ''}`}
            onClick={() => setDifficulty('hard')}
          >
            Сложно
          </button>
        </div>
        <div className="flex gap-2">
          <button className="action-btn" onClick={togglePause} title="Пауза (Пробел)">
            <span className="text-base">{gameState === 'paused' ? '▶️' : '⏸️'}</span>
            <span className="btn-text">{gameState === 'paused' ? 'Играть' : 'Пауза'}</span>
          </button>
          <button className="action-btn" onClick={restartGame} title="Перезапуск (R)">
            <span className="text-base">🔄</span>
            <span className="btn-text">Заново</span>
          </button>
        </div>
      </div>

      {/* Game Board */}
      <div
        ref={wrapperRef}
        className={`game-board-wrapper ${flashBoard ? 'flash' : ''}`}
      >
        <canvas ref={canvasRef} id="gameCanvas" />

        {/* Overlay */}
        {(gameState === 'idle' || gameState === 'gameover') && (
          <div className="game-overlay animate-fade-in">
            <div className="text-center flex flex-col items-center gap-3 p-6">
              <div className="text-5xl animate-float">{overlay.icon}</div>
              <h2 className="text-2xl font-extrabold">{overlay.title}</h2>
              <p className="text-sm text-[var(--text-secondary)] max-w-[280px] leading-relaxed">{overlay.text}</p>
              <button className="start-btn" onClick={startGame}>{overlay.btn}</button>
            </div>
          </div>
        )}

        {/* Pause Indicator */}
        <div className={`pause-indicator ${gameState === 'paused' ? 'visible' : ''}`}>
          <span>⏸️ ПАУЗА</span>
        </div>
      </div>

      {/* Mobile Controls */}
      <div className="mobile-controls w-full justify-center py-2">
        <div className="flex flex-col items-center gap-1">
          <button className="d-pad-btn" onTouchStart={(e) => { e.preventDefault(); handleDPad('up'); }} onClick={() => handleDPad('up')}>
            <svg viewBox="0 0 24 24" width="24" height="24"><path fill="currentColor" d="M7.41 15.41L12 10.83l4.59 4.58L18 14l-6-6-6 6z"/></svg>
          </button>
          <div className="flex gap-1">
            <button className="d-pad-btn" onTouchStart={(e) => { e.preventDefault(); handleDPad('left'); }} onClick={() => handleDPad('left')}>
              <svg viewBox="0 0 24 24" width="24" height="24"><path fill="currentColor" d="M15.41 16.59L10.83 12l4.58-4.59L14 6l-6 6 6 6z"/></svg>
            </button>
            <button className="d-pad-btn" style={{ background: 'var(--bg-secondary)' }} onClick={togglePause}>
              <span className="text-lg">⏸</span>
            </button>
            <button className="d-pad-btn" onTouchStart={(e) => { e.preventDefault(); handleDPad('right'); }} onClick={() => handleDPad('right')}>
              <svg viewBox="0 0 24 24" width="24" height="24"><path fill="currentColor" d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6z"/></svg>
            </button>
          </div>
          <button className="d-pad-btn" onTouchStart={(e) => { e.preventDefault(); handleDPad('down'); }} onClick={() => handleDPad('down')}>
            <svg viewBox="0 0 24 24" width="24" height="24"><path fill="currentColor" d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z"/></svg>
          </button>
        </div>
      </div>

      {/* Footer */}
      <footer className="text-center text-xs text-[var(--text-secondary)] leading-loose">
        <p className="desktop-hint">
          Управление: <kbd className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-1.5 py-0.5 text-[0.7rem]">↑↓←→</kbd> или <kbd className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-1.5 py-0.5 text-[0.7rem]">WASD</kbd> | Пауза: <kbd className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-1.5 py-0.5 text-[0.7rem]">Пробел</kbd> | Рестарт: <kbd className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-1.5 py-0.5 text-[0.7rem]">R</kbd>
        </p>
        <p className="mobile-hint">На мобильных: свайпы или кнопки управления</p>
      </footer>
    </div>
  );
}
