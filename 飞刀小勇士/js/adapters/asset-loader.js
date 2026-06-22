export async function loadSprite(url, timeoutMs = 4000) {
  const image = new Image();
  image.src = url;
  try {
    await Promise.race([
      image.decode ? image.decode() : new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('资源加载超时')), timeoutMs)),
    ]);
    return image;
  } catch {
    return null;
  }
}
