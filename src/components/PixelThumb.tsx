import React, { useEffect, useRef } from 'react';
import { PixelGrid } from '../types/mod';
import { renderPixelGridToCanvas } from '../utils/pixelCanvas';

interface PixelThumbProps {
  grid: PixelGrid;
  size?: number;
  className?: string;
}

export const PixelThumb: React.FC<PixelThumbProps> = ({ grid, size = 32, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (canvasRef.current) {
      renderPixelGridToCanvas(grid, canvasRef.current, 1);
    }
  }, [grid]);

  return (
    <canvas
      ref={canvasRef}
      width={16}
      height={16}
      style={{ width: size, height: size }}
      className={`pixelated shrink-0 rounded-sm ${className}`}
    />
  );
};
