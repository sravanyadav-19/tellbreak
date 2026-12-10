import { randomBytes } from 'node:crypto';
export function secureRandom() { return randomBytes(4).readUInt32BE(0) / 0x1_0000_0000; }
