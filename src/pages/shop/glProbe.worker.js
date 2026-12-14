// Is there a real graphics chip for the 3D plates? Asked in a worker: creating a WebGL context can
// take the main thread for a second or more where it is drawn in software, and the page would
// stop answering taps meanwhile. Answers { gl: context created?, ok: hardware renderer? }.
self.onmessage = () => {
  let gl = null;
  let ok = false;
  try {
    const opts = { failIfMajorPerformanceCaveat: true };
    const c = new OffscreenCanvas(1, 1);
    gl = c.getContext('webgl2', opts) || c.getContext('webgl', opts);
    const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    ok = !!gl && !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* no WebGL here */ }
  self.postMessage({ gl: !!gl, ok });
};
