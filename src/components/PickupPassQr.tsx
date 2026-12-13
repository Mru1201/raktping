import { useMemo } from 'react';

interface PickupPassQrProps {
  payload: string;
  label: string;
}

const GRID_SIZE = 21;

function isFinderZone(row: number, col: number): boolean {
  const inTopLeft = row < 8 && col < 8;
  const inTopRight = row < 8 && col >= GRID_SIZE - 8;
  const inBottomLeft = row >= GRID_SIZE - 8 && col < 8;
  return inTopLeft || inTopRight || inBottomLeft;
}

function buildDeterministicModules(payload: string): ReadonlyArray<{ x: number; y: number }> {
  let seed = 2166136261;
  for (let i = 0; i < payload.length; i += 1) {
    seed ^= payload.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }

  const cells: Array<{ x: number; y: number }> = [];
  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      if (isFinderZone(row, col)) {
        continue;
      }

      // Authentic QR timing lines on row 6 / col 6
      if (row === 6 || col === 6) {
        if ((row + col) % 2 === 0) {
          cells.push({ x: col, y: row });
        }
        continue;
      }

      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      if ((seed & 1) === 1) {
        cells.push({ x: col, y: row });
      }
    }
  }
  return cells;
}

export function PickupPassQr({ payload, label }: PickupPassQrProps) {
  const modules = useMemo(() => buildDeterministicModules(payload), [payload]);

  return (
    <svg
      width="76"
      height="76"
      viewBox="0 0 21 21"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={label}
    >
      <rect width="21" height="21" fill="#FFFFFF" />
      {/* Top-left finder */}
      <rect x="0.6" y="0.6" width="5.8" height="5.8" stroke="#0F172A" strokeWidth="1.2" />
      <rect x="2.2" y="2.2" width="2.6" height="2.6" fill="#0F172A" />
      {/* Top-right finder */}
      <rect x="14.6" y="0.6" width="5.8" height="5.8" stroke="#0F172A" strokeWidth="1.2" />
      <rect x="16.2" y="2.2" width="2.6" height="2.6" fill="#0F172A" />
      {/* Bottom-left finder */}
      <rect x="0.6" y="14.6" width="5.8" height="5.8" stroke="#0F172A" strokeWidth="1.2" />
      <rect x="2.2" y="16.2" width="2.6" height="2.6" fill="#0F172A" />
      {modules.map((cell, idx) => (
        <rect
          key={idx}
          x={cell.x}
          y={cell.y}
          width="0.92"
          height="0.92"
          fill="#0F172A"
        />
      ))}
    </svg>
  );
}
