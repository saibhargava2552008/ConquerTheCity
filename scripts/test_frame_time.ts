import { clampDelta, MAX_FRAME_DT } from '../src/game/core/FrameTime'
let fail = 0
const eq = (name: string, got: number, want: number) => { if (got !== want) { fail++; console.error(`FAIL ${name}: got ${got}, want ${want}`) } else console.log(`ok   ${name}`) }
eq('normal 16.6ms', clampDelta(0.0166), 0.0166)
eq('zero', clampDelta(0), 0)
eq('negative', clampDelta(-0.281), 0)
eq('large', clampDelta(5), MAX_FRAME_DT)
eq('exact max', clampDelta(MAX_FRAME_DT), MAX_FRAME_DT)
eq('NaN', clampDelta(NaN), 0)
eq('Infinity', clampDelta(Infinity), 0)
eq('-Infinity', clampDelta(-Infinity), 0)
if (fail) process.exit(1)
