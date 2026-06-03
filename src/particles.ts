import p5 from 'p5';

export class WeatherParticle {
  x: number; y: number; speed: number; size: number; angle: number; type: string; offset: number;
  pColor: any;
  constructor(p: p5) {
    this.x = Math.random() * p.width;
    this.y = Math.random() * p.height;
    this.speed = 0;
    this.size = 0;
    this.angle = 0;
    this.type = "";
    this.offset = 0;
    this.reset(p);
  }
  reset(p: p5) {
    this.x = Math.random() * p.width;
    this.y = -20;
    this.speed = 1 + Math.random() * 2;
    this.size = 12 + Math.random() * 15;
    this.angle = Math.random() * Math.PI * 2;
    this.offset = Math.random() * 1000;
    if (Math.random() > 0.5) {
      this.type = "🍁";
      // Randomly Red or White for Canadian Theme
      this.pColor = Math.random() > 0.5 ? p.color(255, 30, 30) : p.color(255, 255, 255);
    } else {
      this.type = "❄️";
      this.pColor = p.color(200, 210, 230); // Light icy gray/blue
    }
  }
  update(p: p5) {
    this.y += this.speed;
    this.x += Math.sin(p.frameCount * 0.02 + this.offset) * 0.6;
    this.angle += 0.02;
    if (this.y > p.height + 20) this.reset(p);
  }
  draw(g: p5.Graphics | p5) {
    g.push();
    g.translate(this.x, this.y);
    // @ts-ignore
    g.rotate(this.angle);
    g.fill(this.pColor);
    g.textSize(this.size);
    // @ts-ignore
    g.textAlign(g.CENTER, g.CENTER);
    // @ts-ignore
    g.text(this.type, 0, 0);
    g.pop();
  }
}

export class CollectionEffect {
  pos: p5.Vector; life: number; color: p5.Color;
  constructor(p: p5, x: number, y: number, z: number, col: any) {
    this.pos = p.createVector(x, y, z);
    this.life = 40;
    this.color = col;
  }
  update() { this.life--; }
  draw(p: p5) {
    p.push();
    p.translate(this.pos.x, this.pos.y, this.pos.z);
    p.noStroke();
    const alpha = p.map(this.life, 0, 40, 0, 255);
    p.fill(p.red(this.color), p.green(this.color), p.blue(this.color), alpha);
    for(let i=0; i<8; i++) {
      p.push();
      // @ts-ignore
      p.rotateY(p.TWO_PI * i / 8 + p.frameCount * 0.1);
      // @ts-ignore
      p.translate(p.map(this.life, 40, 0, 0, 150), 0, 0);
      // @ts-ignore
      p.box(15);
      p.pop();
    }
    p.pop();
  }
}

export interface FloatingText {
  x: number; y: number; z: number;
  text: string;
  life: number;
  maxLife: number;
  color: any;
}
