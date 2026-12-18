// 自绘顶栏的窗口拖动（沉浸式顶栏）：<header class="zl-titlebar" data-zleap-drag> 的空白处按下即拖窗口。
// 按钮、链接、输入框等交互元素（或标了 data-zleap-no-drag 的元素）不算空白，照常点击。
// 浏览器里直接打开（npm run preview）没有宿主，postMessage 无人接收，不影响页面。
(() => {
  const INTERACTIVE =
    'button, a, input, textarea, select, label, [role="button"], [role="menuitem"], [contenteditable], [data-zleap-no-drag]';
  let dragging = null;

  window.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || dragging) return;
      const target = event.target;
      const bar = target && target.closest ? target.closest('[data-zleap-drag]') : null;
      if (!bar || (target.closest && target.closest(INTERACTIVE))) return;
      dragging = { pointerId: event.pointerId };
      try {
        bar.setPointerCapture(event.pointerId);
      } catch {
        // 个别浏览器对合成事件不支持捕获；下面仍然监听 window 上的 pointermove
      }
      event.preventDefault();
      window.parent.postMessage(
        {
          type: 'zleap:window-drag',
          phase: 'start',
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          screenX: event.screenX,
          screenY: event.screenY,
        },
        '*',
      );
    },
    true,
  );
  window.addEventListener(
    'pointermove',
    (event) => {
      if (!dragging || event.pointerId !== dragging.pointerId) return;
      window.parent.postMessage(
        {
          type: 'zleap:window-drag',
          phase: 'move',
          pointerId: event.pointerId,
          screenX: event.screenX,
          screenY: event.screenY,
        },
        '*',
      );
    },
    true,
  );
  const end = (event) => {
    if (!dragging || event.pointerId !== dragging.pointerId) return;
    const { pointerId } = dragging;
    dragging = null;
    window.parent.postMessage({ type: 'zleap:window-drag', phase: 'end', pointerId }, '*');
  };
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
})();
