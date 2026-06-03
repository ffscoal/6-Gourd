import fs from 'fs';
import path from 'path';

const dir = 'public';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.mp3'));
for (const f of files) {
  const b = fs.readFileSync(path.join(dir, f));
  console.log(`${f}: ${b[0].toString(16)} ${b[1].toString(16)} ${b[2].toString(16)} ${b[3].toString(16)}`);
}
