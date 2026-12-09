/**
 * Tell the stylesheet when the on-screen keyboard is up (class "kb-open" on <html>), so the
 * bottom bars can step aside. Android shrinks the page itself; iOS shrinks only the visual
 * viewport. Comparing against the tallest height seen covers both.
 */
export function watchKeyboard() {
  const vv = window.visualViewport;
  let tallest = window.innerHeight;
  let width = window.innerWidth;
  const update = () => {
    if (window.innerWidth !== width) {
      // Rotated or resized: start over.
      width = window.innerWidth;
      tallest = window.innerHeight;
    }
    tallest = Math.max(tallest, window.innerHeight);
    const visible = vv ? vv.height : window.innerHeight;
    document.documentElement.classList.toggle('kb-open', tallest - visible > 140);
  };
  vv?.addEventListener('resize', update);
  window.addEventListener('resize', update);
  update();
}
