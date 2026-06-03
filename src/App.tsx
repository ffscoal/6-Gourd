import { useEffect, useRef } from 'react';
import p5 from 'p5';
import { sketch } from './sketch';

export default function App() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const canvas = new p5(sketch);
    return () => canvas.remove();
  }, []);

  return (
    <div
      id="game-container"
      ref={containerRef}
      className="fixed inset-0 bg-white overflow-hidden"
    />
  );
}
