// 每种材质一条 5 级色阶：暗处偏冷、亮处偏暖
export const RAMPS = {
  ink:   ['#0d0b1e','#151230','#1d1a40','#272350','#332e62'],
  steel: ['#2b3157','#4c5a86','#7f92b8','#b9cadd','#f4fbff'],
  dsteel:['#1f2247','#343d6b','#535f92','#7f8fba','#b4c4de'],
  red:   ['#4a0f33','#7d1638','#b8263c','#e2483f','#ff8a5c'],
  lining:['#2a1038','#431746','#611f52','#7d2b5b','#a14468'],
  gold:  ['#6b3222','#a85a24','#e0942e','#ffcf4f','#fff3b0'],
  skin:  ['#7a3a48','#b8625a','#eb9f7c','#ffcba0','#ffe9cc'],
  cream: ['#5a4a72','#9488a6','#cfc4cd','#f2ead9','#ffffff'],
  purple:['#2b1a5e','#45298c','#6a42c0','#9468e6','#c8a4ff'],
  blue:  ['#16245e','#21439c','#2f72d6','#4fb0f5','#aef0ff'],
  bark:  ['#37193a','#5e2c3c','#8c4b3d','#b97747','#e5ae68'],
  leaf:  ['#123f4a','#1c6a50','#3a9a4b','#7ccb4c','#d2f06e'],
  hair:  ['#3a1c48','#6b2d4c','#a8474a','#dc7a4c','#ffb669'],
  leather:['#33183a','#5a2b3e','#88483e','#b87246','#e3a862'],
  eye:   ['#120c22','#120c22','#1a1230','#1a1230','#1a1230'],
  glowY: ['#ffd84f','#ffe878','#fff3a8','#fffbe0','#ffffff'],
  glowC: ['#4fd8f5','#7beaff','#aef6ff','#e0ffff','#ffffff'],
  glowR: ['#ff5a3c','#ff7a3c','#ffa04a','#ffd06a','#fff0b0'],
  belly: ['#5b5a8e','#8f93bd','#c3cbdc','#ecebe0','#ffffff'],
  dark:  ['#120c22','#1b1230','#251a40','#30224e','#3c2c5e'],
}
export const RAMP_NAMES = Object.keys(RAMPS)
export const RI = Object.fromEntries(RAMP_NAMES.map((n,i)=>[n,i]))
export const rgb = h => [1,3,5].map(i=>parseInt(h.slice(i,i+2),16))
export const INK='#0d0b1e'
