import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';

const CyberSnake = () => {
  const canvasRef = useRef(null);
  const requestRef = useRef();
  const lastTimeRef = useRef(0);
  
  // Game constants
  const GRID_SIZE = 30;
  const MAP_SIZE = 3000; // Large map like Wormate.io
  const INITIAL_SPEED = 150; // ms per move
  const SPEED_INCREASE = 0.98; // Speed multiplier per food
  
  // Game state
  const [gameState, setGameState] = useState({
    snake: [{ x: MAP_SIZE / 2, y: MAP_SIZE / 2 }],
    direction: { x: 1, y: 0 },
    nextDirection: { x: 1, y: 0 },
    food: { x: 0, y: 0 },
    score: 0,
    isPlaying: false,
    gameOver: false,
    speed: INITIAL_SPEED,
    camera: { x: 0, y: 0 }
  });

  const [touchStart, setTouchStart] = useState(null);
  const [images, setImages] = useState({});

  // Load images
  useEffect(() => {
    const loadImage = (src) => {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });
    };

    Promise.all([
      loadImage('https://cdn.builder.io/api/v1/image/assets%2FTEMP%2Fcddea5bcb78d4ff9aea8e51ce35a08dd'),
      loadImage('https://cdn.builder.io/api/v1/image/assets%2FTEMP%2F0d5cc5eec43a484e9e5c9dacc3d4e4ea'),
      loadImage('https://cdn.builder.io/api/v1/image/assets%2FTEMP%2F42b2c9f59cf64b938f6a3aae98284c09'),
      loadImage('https://cdn.builder.io/api/v1/image/assets%2FTEMP%2F57cd9ac1e57e42758e044bef3b01e4a9')
    ]).then(([bg, food, head, body]) => {
      setImages({ bg, food, head, body });
    }).catch(err => console.error('Failed to load images:', err));
  }, []);

  // Generate random food position
  const generateFood = useCallback((snake) => {
    let newFood;
    let attempts = 0;
    do {
      newFood = {
        x: Math.floor(Math.random() * (MAP_SIZE / GRID_SIZE)) * GRID_SIZE,
        y: Math.floor(Math.random() * (MAP_SIZE / GRID_SIZE)) * GRID_SIZE
      };
      attempts++;
    } while (
      attempts < 100 &&
      snake.some(segment => segment.x === newFood.x && segment.y === newFood.y)
    );
    return newFood;
  }, []);

  // Initialize food
  useEffect(() => {
    if (gameState.food.x === 0 && gameState.food.y === 0) {
      setGameState(prev => ({
        ...prev,
        food: generateFood(prev.snake)
      }));
    }
  }, [generateFood, gameState.food]);

  // Handle keyboard input
  useEffect(() => {
    const handleKeyPress = (e) => {
      if (!gameState.isPlaying) return;
      
      const key = e.key.toLowerCase();
      const { direction } = gameState;
      
      if ((key === 'arrowup' || key === 'w') && direction.y === 0) {
        setGameState(prev => ({ ...prev, nextDirection: { x: 0, y: -1 } }));
      } else if ((key === 'arrowdown' || key === 's') && direction.y === 0) {
        setGameState(prev => ({ ...prev, nextDirection: { x: 0, y: 1 } }));
      } else if ((key === 'arrowleft' || key === 'a') && direction.x === 0) {
        setGameState(prev => ({ ...prev, nextDirection: { x: -1, y: 0 } }));
      } else if ((key === 'arrowright' || key === 'd') && direction.x === 0) {
        setGameState(prev => ({ ...prev, nextDirection: { x: 1, y: 0 } }));
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [gameState.isPlaying, gameState.direction]);

  // Handle touch input
  const handleTouchStart = (e) => {
    const touch = e.touches[0];
    setTouchStart({ x: touch.clientX, y: touch.clientY });
  };

  const handleTouchEnd = (e) => {
    if (!touchStart || !gameState.isPlaying) return;
    
    const touch = e.changedTouches[0];
    const deltaX = touch.clientX - touchStart.x;
    const deltaY = touch.clientY - touchStart.y;
    const { direction } = gameState;
    
    if (Math.abs(deltaX) > Math.abs(deltaY)) {
      // Horizontal swipe
      if (deltaX > 30 && direction.x === 0) {
        setGameState(prev => ({ ...prev, nextDirection: { x: 1, y: 0 } }));
      } else if (deltaX < -30 && direction.x === 0) {
        setGameState(prev => ({ ...prev, nextDirection: { x: -1, y: 0 } }));
      }
    } else {
      // Vertical swipe
      if (deltaY > 30 && direction.y === 0) {
        setGameState(prev => ({ ...prev, nextDirection: { x: 0, y: 1 } }));
      } else if (deltaY < -30 && direction.y === 0) {
        setGameState(prev => ({ ...prev, nextDirection: { x: 0, y: -1 } }));
      }
    }
    
    setTouchStart(null);
  };

  // Game logic
  const updateGame = useCallback(() => {
    setGameState(prev => {
      if (!prev.isPlaying || prev.gameOver) return prev;

      const direction = prev.nextDirection;
      const head = prev.snake[0];
      const newHead = {
        x: head.x + direction.x * GRID_SIZE,
        y: head.y + direction.y * GRID_SIZE
      };

      // Check wall collision
      if (newHead.x < 0 || newHead.x >= MAP_SIZE || newHead.y < 0 || newHead.y >= MAP_SIZE) {
        return { ...prev, gameOver: true, isPlaying: false };
      }

      // Check self collision
      if (prev.snake.some(segment => segment.x === newHead.x && segment.y === newHead.y)) {
        return { ...prev, gameOver: true, isPlaying: false };
      }

      const newSnake = [newHead, ...prev.snake];
      let newFood = prev.food;
      let newScore = prev.score;
      let newSpeed = prev.speed;

      // Check food collision
      if (newHead.x === prev.food.x && newHead.y === prev.food.y) {
        newFood = generateFood(newSnake);
        newScore += 10;
        newSpeed = prev.speed * SPEED_INCREASE;
      } else {
        newSnake.pop();
      }

      // Update camera to follow snake
      const canvas = canvasRef.current;
      if (canvas) {
        const newCamera = {
          x: newHead.x - canvas.width / 2,
          y: newHead.y - canvas.height / 2
        };
        
        return {
          ...prev,
          snake: newSnake,
          direction,
          food: newFood,
          score: newScore,
          speed: newSpeed,
          camera: newCamera
        };
      }

      return prev;
    });
  }, [generateFood]);

  // Animation loop
  const animate = useCallback((time) => {
    if (lastTimeRef.current === 0) {
      lastTimeRef.current = time;
    }

    const deltaTime = time - lastTimeRef.current;

    if (deltaTime >= gameState.speed) {
      updateGame();
      lastTimeRef.current = time;
    }

    // Render
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    
    if (ctx && images.bg) {
      // Clear canvas
      ctx.fillStyle = '#0a0e27';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw tiled background
      const pattern = ctx.createPattern(images.bg, 'repeat');
      ctx.save();
      ctx.translate(-gameState.camera.x, -gameState.camera.y);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);

      // Draw grid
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

      // Draw food
      if (images.food) {
        ctx.drawImage(
          images.food,
          gameState.food.x - GRID_SIZE / 2,
          gameState.food.y - GRID_SIZE / 2,
          GRID_SIZE * 2,
          GRID_SIZE * 2
        );
      }

      // Draw snake
      gameState.snake.forEach((segment, index) => {
        if (index === 0 && images.head) {
          // Draw head
          ctx.save();
          ctx.translate(segment.x, segment.y);
          
          // Rotate based on direction
          let angle = 0;
          if (gameState.direction.x === 1) angle = 0;
          else if (gameState.direction.x === -1) angle = Math.PI;
          else if (gameState.direction.y === 1) angle = Math.PI / 2;
          else if (gameState.direction.y === -1) angle = -Math.PI / 2;
          
          ctx.rotate(angle);
          ctx.drawImage(
            images.head,
            -GRID_SIZE,
            -GRID_SIZE / 2,
            GRID_SIZE * 2,
            GRID_SIZE
          );
          ctx.restore();
        } else if (images.body) {
          // Draw body
          ctx.drawImage(
            images.body,
            segment.x - GRID_SIZE / 2,
            segment.y - GRID_SIZE / 2,
            GRID_SIZE,
            GRID_SIZE
          );
        }
      });

      ctx.restore();
    }

    if (gameState.isPlaying && !gameState.gameOver) {
      requestRef.current = requestAnimationFrame(animate);
    }
  }, [gameState, images, updateGame]);

  useEffect(() => {
    if (gameState.isPlaying && !gameState.gameOver) {
      requestRef.current = requestAnimationFrame(animate);
      return () => {
        if (requestRef.current) {
          cancelAnimationFrame(requestRef.current);
        }
      };
    }
  }, [gameState.isPlaying, gameState.gameOver, animate]);

  // Handle canvas resize
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight - 120;
    }
  }, []);

  const startGame = () => {
    setGameState(prev => ({
      ...prev,
      isPlaying: true
    }));
  };

  const pauseGame = () => {
    setGameState(prev => ({
      ...prev,
      isPlaying: false
    }));
  };

  const resetGame = () => {
    const initialSnake = [{ x: MAP_SIZE / 2, y: MAP_SIZE / 2 }];
    setGameState({
      snake: initialSnake,
      direction: { x: 1, y: 0 },
      nextDirection: { x: 1, y: 0 },
      food: generateFood(initialSnake),
      score: 0,
      isPlaying: false,
      gameOver: false,
      speed: INITIAL_SPEED,
      camera: { x: MAP_SIZE / 2 - (window.innerWidth / 2), y: MAP_SIZE / 2 - ((window.innerHeight - 120) / 2) }
    });
    lastTimeRef.current = 0;
  };

  return (
    <div className="w-full h-screen bg-gray-900 flex flex-col">
      {/* Header */}
      <div className="bg-gradient-to-r from-cyan-900 to-purple-900 p-4 shadow-lg">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <h1 className="text-3xl font-bold text-cyan-400 tracking-wider">CYBER SNAKE</h1>
          <div className="text-2xl font-bold text-white">
            Score: <span className="text-cyan-400">{gameState.score}</span>
          </div>
        </div>
      </div>

      {/* Game Canvas */}
      <div className="flex-1 relative">
        <canvas
          ref={canvasRef}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="w-full h-full"
        />
        
        {/* Game Over Overlay */}
        {gameState.gameOver && (
          <div className="absolute inset-0 bg-black bg-opacity-75 flex items-center justify-center">
            <div className="bg-gradient-to-br from-cyan-900 to-purple-900 p-8 rounded-lg text-center border-2 border-cyan-400">
              <h2 className="text-4xl font-bold text-cyan-400 mb-4">GAME OVER</h2>
              <p className="text-2xl text-white mb-6">Final Score: {gameState.score}</p>
              <button
                onClick={resetGame}
                className="bg-cyan-500 hover:bg-cyan-600 text-white px-8 py-3 rounded-lg font-bold text-lg transition-colors"
              >
                Play Again
              </button>
            </div>
          </div>
        )}
        
        {/* Start Screen */}
        {!gameState.isPlaying && !gameState.gameOver && (
          <div className="absolute inset-0 bg-black bg-opacity-75 flex items-center justify-center">
            <div className="bg-gradient-to-br from-cyan-900 to-purple-900 p-8 rounded-lg text-center border-2 border-cyan-400">
              <h2 className="text-4xl font-bold text-cyan-400 mb-4">CYBER SNAKE</h2>
              <p className="text-white mb-6">Use arrow keys or swipe to control</p>
              <button
                onClick={startGame}
                className="bg-cyan-500 hover:bg-cyan-600 text-white px-8 py-3 rounded-lg font-bold text-lg transition-colors"
              >
                Start Game
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="bg-gradient-to-r from-cyan-900 to-purple-900 p-4">
        <div className="max-w-4xl mx-auto flex items-center justify-center gap-4">
          {!gameState.isPlaying && !gameState.gameOver && (
            <button
              onClick={startGame}
              className="bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-lg font-bold flex items-center gap-2 transition-colors"
            >
              <Play size={20} /> Start
            </button>
          )}
          {gameState.isPlaying && (
            <button
              onClick={pauseGame}
              className="bg-yellow-600 hover:bg-yellow-700 text-white px-6 py-3 rounded-lg font-bold flex items-center gap-2 transition-colors"
            >
              <Pause size={20} /> Pause
            </button>
          )}
          <button
            onClick={resetGame}
            className="bg-red-600 hover:bg-red-700 text-white px-6 py-3 rounded-lg font-bold flex items-center gap-2 transition-colors"
          >
            <RotateCcw size={20} /> Reset
          </button>
        </div>
      </div>
    </div>
  );
};

export default CyberSnake;