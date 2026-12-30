// Diegetic Left-Wrist HUD for Immersive WebXR Sessions
import * as T from './vendor/three.module.js';

export function createWristHUD() {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.NoColorSpace;

  const mat = new T.MeshBasicMaterial({
    map: tex,
    transparent: true,
    side: T.DoubleSide
  });
  const panel = new T.Mesh(new T.PlaneGeometry(0.16, 0.088), mat);
  panel.name = 'VRWristHUD';
  panel.visible = false;

  let lastKey = '';

  function update({ visible, score = 0, speed = 0, botEnabled = true, lastTrick = '', horizonLock = 'full', handPos, handQuat }) {
    panel.visible = Boolean(visible);
    if (!panel.visible) return;

    if (handPos && handQuat) {
      panel.position.copy(handPos);
      panel.quaternion.copy(handQuat);
      // Offset slightly above the back of the left wrist/forearm
      panel.translateY(0.065);
      panel.translateZ(0.05);
      panel.rotateX(-Math.PI * 0.35);
    }

    const s = Math.round(score);
    const spd = Math.round(speed * 10) / 10;
    const key = `${s}|${spd}|${botEnabled}|${lastTrick}|${horizonLock}`;
    if (key === lastKey || !ctx) return;
    lastKey = key;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(18, 25, 24, 0.88)';
    ctx.strokeStyle = '#9fe6d1';
    ctx.lineWidth = 4;
    ctx.fillRect(4, 4, canvas.width - 8, canvas.height - 8);
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

    ctx.fillStyle = '#9fe6d1';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('TONY EAGLE VR · 3-PT IK', 16, 30);

    ctx.fillStyle = '#ffdf6f';
    ctx.font = 'bold 42px monospace';
    ctx.fillText(s.toLocaleString(), 16, 80);

    ctx.fillStyle = '#f3eee0';
    ctx.font = '18px monospace';
    ctx.fillText(`SPD ${spd.toFixed(1)} m/s  BOT:${botEnabled ? 'ON' : 'OFF'}`, 16, 114);
    ctx.fillStyle = '#c2cdc3';
    ctx.font = '16px monospace';
    ctx.fillText(`HORIZON:${horizonLock.toUpperCase()}  ${lastTrick ? '· ' + lastTrick.slice(0, 14) : ''}`, 16, 148);

    tex.needsUpdate = true;
  }

  return { mesh: panel, update };
}
