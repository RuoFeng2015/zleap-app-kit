/**
 * 自绘顶栏的窗口拖动（沉浸式顶栏）。
 *
 * 云开发应用的页面铺满整个窗口，顶栏是应用自己画的 <header class="zl-titlebar" data-zleap-drag>。
 * 在 [data-zleap-drag] 的空白处按下 → 告诉 zleapOS 宿主开始拖窗口，之后逐次上报指针移动，松手结束。
 * 按钮、链接、输入框等交互元素（或标了 data-zleap-no-drag 的元素）不算空白，照常点击。
 * 浏览器里直接打开（npm run preview）没有宿主，postMessage 无人接收，不影响页面。
 */
const INTERACTIVE =
  'button, a, input, textarea, select, label, [role="button"], [role="menuitem"], [contenteditable], [data-zleap-no-drag]';

export function installTitlebarDrag(): void {
  let dragging: { pointerId: number; target: Element } | null = null;

  window.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || dragging) return;
      const target = event.target as Element | null;
      const bar = target?.closest?.('[data-zleap-drag]');
      if (!bar || target?.closest?.(INTERACTIVE)) return;
      dragging = { pointerId: event.pointerId, target: bar };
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

  const end = (event: PointerEvent) => {
    if (!dragging || event.pointerId !== dragging.pointerId) return;
    const { pointerId } = dragging;
    dragging = null;
    window.parent.postMessage({ type: 'zleap:window-drag', phase: 'end', pointerId }, '*');
  };
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
}
