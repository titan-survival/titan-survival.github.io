import * as THREE from 'three';

/**
 * Vector Rig: fire a hook at a surface (F), hold Space to reel in, swing on the rope,
 * Shift for a gas burst, F again (or right-click) to release with momentum.
 */
export class Grapple {
  constructor(game, player) {
    this.game = game;
    this.player = player;
    this.state = 'idle';
    this.anchor = new THREE.Vector3();
    this.hookPos = new THREE.Vector3();
    this.anchorPart = null;
    this.anchorOwner = null;
    this.localOffset = new THREE.Vector3();
    this.ropeLen = 0;
    this.cooldown = 0;
    this.burstCD = 0;
    this.fireT = 0; this.fireDur = 0.1;
    this.reeling = false;

    const ropeGeo = new THREE.BoxGeometry(0.05, 0.05, 1);
    ropeGeo.translate(0, 0, 0.5);
    this.rope = new THREE.Mesh(ropeGeo, new THREE.MeshBasicMaterial({ color: 0x2a2a2a }));
    this.rope.visible = false;
    this.rope.frustumCulled = false;
    this.hook = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshLambertMaterial({ color: 0xb0b4b8 }));
    this.hook.visible = false;
    game.scene.add(this.rope, this.hook);
  }
  get attached() { return this.state === 'attached'; }

  stats() {
    const g = this.game;
    const base = g.inventory.grapple();
    if (!base) return null;
    const mob = g.progression.perks.mobility;
    return { range: base.range * (1 + mob * 0.06), reel: base.reel, cost: base.cost * (1 - mob * 0.08) };
  }

  tryFire() {
    const g = this.game;
    if (this.state !== 'idle') { this.release(); return; }
    const st = this.stats();
    if (!st) { g.ui.toast('Equip a Vector Rig in your Rig slot (I) to grapple.', 'warn'); return; }
    if (this.cooldown > 0) return;
    const aim = g.aim;
    if (!aim || !aim.valid) { g.audio.play('dryfire'); return; }
    if (!this.player.useStamina(7 * st.cost)) { g.ui.toast('Not enough stamina to fire the rig.', 'warn'); return; }
    this.state = 'firing';
    this.anchor.copy(aim.point);
    this.anchorPart = aim.sphere ? aim.sphere.part : null;
    this.anchorOwner = aim.sphere ? aim.sphere.owner : null;
    if (this.anchorPart) { this.anchorPart.updateWorldMatrix(true, false); this.localOffset.copy(this.anchorPart.worldToLocal(aim.point.clone())); }
    this.fireT = 0;
    this.fireDur = Math.max(0.06, aim.dist / 140);
    this.hookPos.copy(this.player.position).setY(this.player.position.y + 1);
    g.audio.play('grappleFire');
    g.creatures.noise(this.player.position, 26);
    g.events.emit('grapple');
  }

  release(silent = false) {
    if (this.state === 'idle') return;
    this.state = 'idle';
    this.cooldown = 0.2;
    this.anchorPart = null; this.anchorOwner = null;
    this.rope.visible = false;
    this.hook.visible = false;
    if (!silent) this.game.audio.play('grappleRelease');
  }

  update(dt, input, uiOpen) {
    const g = this.game, p = this.player;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.burstCD = Math.max(0, this.burstCD - dt);
    this.reeling = false;
    if (!uiOpen) {
      if (input.wasPressed('KeyF')) this.tryFire();
      if (this.state !== 'idle' && input.mouseClicked(2) && !g.inventory.equipment.offhand) this.release();
    }
    if (this.state === 'idle') { g.audio.setReel(0); return; }

    if (this.anchorPart) {
      if (this.anchorOwner && this.anchorOwner.dead) { this.release(); return; }
      this.anchorPart.updateWorldMatrix(true, false);
      this.anchor.copy(this.localOffset).applyMatrix4(this.anchorPart.matrixWorld);
    }
    const hip = p.position.clone(); hip.y += 1.0;

    if (this.state === 'firing') {
      this.fireT += dt;
      const k = Math.min(1, this.fireT / this.fireDur);
      this.hookPos.lerpVectors(hip, this.anchor, k);
      if (k >= 1) {
        this.state = 'attached';
        this.ropeLen = hip.distanceTo(this.anchor);
        if (p.grounded) { p.velocity.y = Math.max(p.velocity.y, 7); p.grounded = false; }
        g.audio.play('grappleHit');
        g.effects.burst(this.anchor, this.anchorPart ? 'steam' : 'dust', 6);
      }
    } else {
      this.hookPos.copy(this.anchor);
      const st = this.stats() || { reel: 24, cost: 1, range: 45 };
      const to = new THREE.Vector3().subVectors(this.anchor, hip);
      const d = to.length();
      const dir = to.divideScalar(d || 1);
      if (!uiOpen && input.isDown('Space')) {
        if (p.useStamina(9 * st.cost * dt)) {
          this.reeling = true;
          this.ropeLen = Math.max(1.2, Math.min(this.ropeLen, d) - st.reel * dt);
          p.velocity.addScaledVector(dir, 34 * dt);
          const along = p.velocity.dot(dir);
          if (along > st.reel * 1.3) p.velocity.addScaledVector(dir, (st.reel * 1.3 - along) * 0.5);
        }
      }
      // gas burst
      if (!uiOpen && input.wasPressed('ShiftLeft') && this.burstCD <= 0 && p.useStamina(10 * st.cost)) {
        const cf = new THREE.Vector3();
        g.camera.getWorldDirection(cf);
        p.velocity.addScaledVector(cf, 11);
        this.burstCD = 0.9;
        g.audio.play('burst');
        g.effects.burst(hip, 'gas', 14);
      }
      // rope constraint (inextensible, can go slack)
      if (d > this.ropeLen) {
        const vr = p.velocity.dot(dir);
        const want = Math.min((d - this.ropeLen) * 6, st.reel * 1.15);
        if (vr < want) p.velocity.addScaledVector(dir, want - vr);
      }
      // arrive at anchor on a surface: vault up onto it
      if (d < 2.2 && this.reeling && !this.anchorPart) {
        p.velocity.multiplyScalar(0.3);
        p.velocity.y = Math.max(p.velocity.y, 7.5);
        this.release(true);
        g.audio.play('jump');
      }
      // hanging on a Colossal: hold position near the anchor
      if (this.anchorPart && d < 2.5) {
        p.velocity.multiplyScalar(1 - Math.min(1, dt * 6));
        p.velocity.addScaledVector(dir, d * 4 * dt);
      }
      if (d > st.range * 1.35) this.release();
      if (p.grounded && !this.reeling && d < this.ropeLen - 0.5 && p.velocity.lengthSq() < 4) {
        // standing under slack rope keeps it; nothing to do
      }
      g.audio.setReel(this.reeling ? 1 : 0);
    }
    // visuals
    this.rope.visible = this.hook.visible = true;
    this.rope.position.copy(hip);
    const len = hip.distanceTo(this.hookPos);
    this.rope.scale.set(1, 1, Math.max(0.01, len));
    this.rope.lookAt(this.hookPos);
    this.hook.position.copy(this.hookPos);
  }
}
