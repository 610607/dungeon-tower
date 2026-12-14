  const art=__SIX_ART__
  const attach=async(native,roster,pixels)=>{
    const portraits=companyPortraits(await pixels(__SIX_PORTRAITS__),__SIX_CATALOG__,dresser,compose)
    return companyRig(native,roster,art,Skeleton48.solve,paint48,portraits)
  }
  // 游戏拿 cast 排来客的名字和换装选项：只给冒险者。守方人形另放在 court，要用按 id 取（rig.defender）。
  attach.cast=art.cast.filter(c=>c.group!=='court')
  attach.court=art.cast.filter(c=>c.group==='court')
  return attach
