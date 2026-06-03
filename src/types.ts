import p5 from 'p5';

export enum GameState { CINEMATIC, START, DIFFICULTY, PLAY, PAUSE, GAMEOVER, TRANSITION, START_TRANSITION, WIN }

export interface Projectile {
  pos: p5.Vector;
  vel: p5.Vector;
  type: string;
  size?: number;
  hp?: number;
  maxHp?: number;
  hitFlash?: number;
  life: number;
  isEnemyState?: { timer: number };
}

export interface EnemyProjectile extends Projectile {
  curve?: number;
  startTime?: number;
}

export interface HeatZone {
  x: number;
  y: number;
  size: number;
  life: number;
}

export interface Particle {
  pos: p5.Vector;
  life: number;
}
