/* Client-side screenshot OCR for the web preview.
 * Chinese recognition data is downloaded once into this browser.
 * The screenshot itself is not uploaded. There is no project server.
 */
(function () {
  const SCRIPT = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
  const VARIANTS = [
    { x: 0, y: 0, w: 1, h: 1, scale: 1.2 },
    { x: 0.42, y: 0.22, w: 0.56, h: 0.5, scale: 2.2 },
    { x: 0.5, y: 0.32, w: 0.46, h: 0.3, scale: 3 },
  ];

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      if (globalThis.Tesseract) {
        resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = src;
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(new Error("tesseract")); };
      document.head.appendChild(script);
    });
  }

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("image"));
      };
      img.src = url;
    });
  }

  function renderVariant(img, box) {
    const sx = Math.max(0, Math.floor(img.width * box.x));
    const sy = Math.max(0, Math.floor(img.height * box.y));
    const sw = Math.max(1, Math.floor(img.width * box.w));
    const sh = Math.max(1, Math.floor(img.height * box.h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sw * box.scale));
    canvas.height = Math.max(1, Math.round(sh * box.scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = image.data;
    let min = 255;
    let max = 0;
    for (let i = 0; i < data.length; i += 4) {
      const y = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) | 0;
      data[i] = data[i + 1] = data[i + 2] = y;
      if (y < min) min = y;
      if (y > max) max = y;
    }
    const span = Math.max(1, max - min);
    for (let i = 0; i < data.length; i += 4) {
      let v = ((data[i] - min) * 255) / span;
      v = (v - 128) * 2 + 128;
      const next = v < 0 ? 0 : v > 255 ? 255 : v;
      data[i] = data[i + 1] = data[i + 2] = next;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  function recognizeFile(file) {
    if (!file || !file.type || file.type.indexOf("image/") !== 0) {
      return Promise.reject(new Error("image"));
    }
    return loadScript(SCRIPT).then(loadImage.bind(null, file)).then(function (img) {
      const workerPromise = globalThis.Tesseract.createWorker("chi_sim");
      return workerPromise.then(function (worker) {
        const texts = [];
        let chain = Promise.resolve();
        VARIANTS.forEach(function (box) {
          chain = chain.then(function () {
            return worker.recognize(renderVariant(img, box)).then(function (res) {
              texts.push(res && res.data ? res.data.text : "");
            });
          });
        });
        return chain.then(function () {
          return worker.terminate().then(function () { return texts; });
        }).catch(function (error) {
          return worker.terminate().then(function () { throw error; });
        });
      });
    });
  }

  globalThis.SepuScreenshot = { recognizeFile: recognizeFile };
})();
