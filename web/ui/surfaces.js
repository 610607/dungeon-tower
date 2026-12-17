  // 所有悬浮卡共享安全边距、越界翻转、入场与销毁。内容和锁定策略由调用者管理。
  const Surface = {
    create(type, layer = 90) {
      const el = document.createElement("div");
      el.className = "htip " + type;
      el.setAttribute("role", "tooltip");
      el.style.zIndex = layer;
      if (RM) el.classList.add("still");
      document.body.appendChild(el);
      return el;
    },
    place(el, r, side = "side") {
      const w = el.offsetWidth, h = el.offsetHeight, gap = 9;
      const clamp = (v, max) => Math.round(Math.max(6, Math.min(max - 6, v))) + "px";
      let x = r.right + gap, y = r.top;
      if (x + w > innerWidth - 6) x = r.left - gap - w;
      if (side === "phone") { x = (innerWidth - w) / 2; y = r.bottom + 5; }
      else if (side === "below" || x < 6) {
        x = r.left;
        y = r.bottom + gap + h <= innerHeight - 6 ? r.bottom + gap : r.top - gap - h;
        if (y < 6) { y = r.top; x = r.right + gap + w < innerWidth ? r.right + gap : r.left - w - gap; }
      }
      el.style.left = clamp(x, innerWidth - w);
      el.style.top = clamp(y, innerHeight - h);
    },
    remove(el) {
      if (!el) return;
      mount(null, el);
      el.remove();
    }
  };
