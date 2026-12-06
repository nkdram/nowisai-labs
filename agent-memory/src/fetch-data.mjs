// Downloads the public LoCoMo file (2.8 MB). It is not committed: CC BY-NC 4.0, fetch it yourself.
import { writeFileSync, mkdirSync } from 'node:fs';
const url = 'https://raw.githubusercontent.com/snap-research/locomo/main/data/locomo10.json';
mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
const res = await fetch(url); if (!res.ok) throw new Error(res.status);
writeFileSync(new URL('../data/locomo10.json', import.meta.url), Buffer.from(await res.arrayBuffer()));
console.log('saved data/locomo10.json');
