// One shared rest pose for mannequin, registration, assembly and clips.
const Standard48=(()=>{
  const parents={root:null,pelvis:'root',chest:'pelvis',neck:'chest',brow:'neck',
    nearShoulder:'chest',farShoulder:'chest',nearElbow:'nearShoulder',farElbow:'farShoulder',
    nearHand:'nearElbow',farHand:'farElbow',rearKnee:'pelvis',leadKnee:'pelvis',
    rearFoot:'rearKnee',leadFoot:'leadKnee'}
  const rest={root:[21,46],pelvis:[20,37],chest:[21,30],neck:[21,24],brow:[25,15],
    nearShoulder:[14,30],farShoulder:[26,30],nearElbow:[14,34],farElbow:[28,33],
    rearKnee:[16,40],leadKnee:[25,40],nearHand:[17,35],farHand:[32,33],
    rearFoot:[15,45],leadFoot:[26,45]}
  const mounts={scalp:'brow',features:'brow',crown:'brow',sideburn:'brow',bangs:'brow',ear:'brow',farEar:'brow',pin:'brow',cap:'brow',farLock:'brow',
    backHair:'brow',frontHair:'brow',tail:'pelvis',wing:'chest',cape:['nearShoulder','farShoulder'],hand:'farHand'}
  // rest 是母图和配件的登记坐标（48×48）。出画时髋以下整体下移 legs 格，画布高 height（#16）。
  return {version:2,size:48,height:54,legs:6,parents,rest,mounts}
})()
if(typeof module==='object')module.exports=Standard48
