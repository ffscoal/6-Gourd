import fs from 'fs';
const files = fs.readdirSync('public').filter(f => f.endsWith('.mp3'));
files.forEach(f => {
  const magic = fs.readFileSync(`public/${f}`).subarray(0, 100).toString('utf-8');
  console.log(`${f}: ${magic.replace(/\n/g, ' ').substring(0, 50)}`);
});
