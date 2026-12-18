// Only injected by tools/preview.py. Keep the current tab intact until the user saves.
(() => {
  const loaded = document.currentScript.dataset.revision;
  let candidate, checking = false;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Update ready · Save and reload";
  button.style.cssText = "position:fixed;top:60px;left:50%;transform:translateX(-50%);z-index:99999;border:1px solid #ffffff45;border-radius:10px;background:#202224;color:white;box-shadow:0 6px 24px #0008;padding:12px 16px;white-space:nowrap";
  button.onclick = async () => {
    button.disabled = true;
    try {
      if (await persistSession()) return location.reload();
    } catch (error) {
      console.warn("Could not save the local preview", error);
    }
    button.disabled = false;
    button.textContent = "Save failed · Retry update";
  };
  async function check() {
    if (document.hidden || checking || button.isConnected) return;
    checking = true;
    try {
      const response = await fetch("__revision", {cache:"no-store"});
      if (!response.ok) return;
      const next = await response.text();
      if (next !== loaded && candidate === next) document.body.append(button);
      candidate = next;
    } catch {
      // The development server may be restarting.
    } finally {
      checking = false;
    }
  }
  setInterval(check, 2500);
  document.addEventListener("visibilitychange", check);
})();
