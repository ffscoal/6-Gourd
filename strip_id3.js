import fs from 'fs';
import path from 'path';

function stripId3(filePath) {
  const buffer = fs.readFileSync(filePath);
  if (buffer.length < 10) return;
  if (buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33) {
    // ID3 header
    const size = (buffer[6] << 21) | (buffer[7] << 14) | (buffer[8] << 7) | buffer[9];
    const totalSize = size + 10;
    console.log(`Stripping ID3 from ${filePath}: ${totalSize} bytes`);
    const newBuffer = buffer.subarray(totalSize);
    fs.writeFileSync(filePath, newBuffer);
  } else {
    console.log(`No ID3 tag found safely in ${filePath}`);
  }
}

const dir = 'public';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.mp3'));
for (const f of files) {
  stripId3(path.join(dir, f));
}
