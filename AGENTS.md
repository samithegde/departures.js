## 3D experience
- The experience is built on three.js with the `3d-game` skill. Before any change to the scene, its rendering or its performance, small fixes included, read that skill when it is in your skill list. Why: flicker, freezes and lag in a three.js scene have causes that the obvious fix misses.
- Keep the full-screen airport viewer in `src/components/terminal` and disable SSR on its route. Why: WebGL and camera input need the browser.
