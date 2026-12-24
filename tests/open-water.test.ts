import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { WATER_PROFILES, type WaterWorldId } from '../src/config/waterProfiles';
import { MarineSnow } from '../src/environment/shared/MarineSnow';
import { WaterDome, WATER_LIGHT } from '../src/environment/outer/WaterDome';
import { createOuterHorizon } from '../src/environment/outer/OuterHorizon';
import { WaterBackdrop } from '../src/rendering/atmosphere/WaterBackdrop';
import {
  installDeepFog,
  lookThroughWater,
  stillWater,
  waterLookUniforms,
} from '../src/rendering/deepFog';

const { waterUp, waterDown } = waterLookUniforms;
const light = (hex: number) => {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
};
const OPEN = (Object.keys(WATER_PROFILES) as WaterWorldId[]).filter(
  (id) => WATER_PROFILES[id].open,
);

describe('Astra A12B open water', () => {
  beforeAll(() => installDeepFog());
  it('reaches every fogged shader, built in or written here, through one shared value', () => {
    for (const id of ['standard', 'basic', 'points'] as const) {
      const own = THREE.UniformsUtils.clone(THREE.ShaderLib[id].uniforms);
      expect(own.waterUp.value, id).toBe(waterUp.value);
      expect(own.waterDown.value, id).toBe(waterDown.value);
    }
    const merged = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
    expect(merged.waterUp.value).toBe(waterUp.value);
  });
  it('paints the backdrop with the colour the fog fades to', () => {
    const b = new WaterBackdrop('kelp');
    expect(THREE.ShaderChunk.fog_fragment).toContain('waterToward(');
    expect(b.mesh.material.fragmentShader).toContain('waterToward( slope )');
    expect(b.mesh.material.uniforms.waterUp.value).toBe(waterUp.value);
    expect(b.mesh.material.fog).toBe(true);
    let freed = 0;
    b.mesh.geometry.addEventListener('dispose', () => freed++);
    b.mesh.material.addEventListener('dispose', () => freed++);
    b.dispose();
    b.dispose();
    expect(freed).toBe(2);
  });
  it('measures fog by true distance, so turning the head never clears the water', () => {
    expect(THREE.ShaderChunk.fog_vertex).toContain('vFogView = mvPosition.xyz');
    expect(THREE.ShaderChunk.fog_fragment).toContain('length( vFogView )');
    expect(THREE.ShaderChunk.fog_fragment).not.toContain('mvPosition.z');
  });
  it('is the same every way in the aquarium, and scales exactly to its ends elsewhere', () => {
    expect(WATER_PROFILES.tank.open).toBeNull();
    const level = new THREE.Color(0x204060),
      up = new THREE.Color(0x408090),
      down = new THREE.Color(0x102030);
    lookThroughWater(level, up, down);
    // 0x40 / 0x20 - 1, 0x80 / 0x40 - 1, 0x90 / 0x60 - 1, as displayed.
    expect(waterUp.value.x).toBeCloseTo(1, 4);
    expect(waterUp.value.y).toBeCloseTo(1, 4);
    expect(waterUp.value.z).toBeCloseTo(0.5, 4);
    expect(waterDown.value.x).toBeCloseTo(-0.5, 4);
    stillWater();
    expect(waterUp.value.length() + waterDown.value.length()).toBe(0);
  });
  it('is darker below everywhere, and brighter overhead wherever there is a sky', () => {
    expect(OPEN).toHaveLength(5);
    for (const id of OPEN) {
      const p = WATER_PROFILES[id],
        level = id === 'outer' ? WATER_LIGHT.shallow : p.water;
      expect(light(p.open!.below), id).toBeLessThan(light(level));
      // The cave has a roof: its light is the skylight's alone.
      if (id === 'cave')
        expect(light(p.open!.overhead)).toBeLessThan(light(level));
      else expect(light(p.open!.overhead), id).toBeGreaterThan(light(level));
    }
  });
  it('keeps the outer reef’s surface as bright from the deep as the light allows', () => {
    const dome = new WaterDome();
    dome.update(new THREE.Vector3(0, 6, 0));
    const shallow = waterUp.value.x,
      horizon = dome.horizon.clone();
    dome.update(new THREE.Vector3(0, -14, 0));
    expect(dome.shade).toBe(1);
    expect(dome.horizon.b).toBeLessThan(horizon.b);
    // The horizon darkens but the surface stays, so the change of colour up to it grows.
    expect(waterUp.value.x).toBeGreaterThan(shallow);
    dome.dispose();
    stillWater();
  });
  it('draws far silhouettes as a shade of the water, with no foot to see', () => {
    const h = createOuterHorizon();
    const mesh = h.root.children[0] as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.MeshBasicMaterial
      >,
      alpha = mesh.geometry.getAttribute('color');
    expect(mesh.material.blendSrc).toBe(THREE.ZeroFactor);
    expect(mesh.material.blendDst).toBe(THREE.OneMinusSrcAlphaFactor);
    expect(alpha.itemSize).toBe(4);
    const values = Array.from({ length: alpha.count }, (_, i) => alpha.getW(i));
    expect(Math.min(...values)).toBe(0);
    expect(Math.max(...values)).toBe(1);
    h.dispose();
  });
  it('lights drifting specks in the shafts and fades them at the edge of the field', () => {
    const snow = new MarineSnow({
      count: 4,
      reach: 8,
      size: 0.02,
      color: 0xffffff,
      opacity: 0.3,
      sink: 0,
      wander: 0,
    });
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: THREE.ShaderLib.points.vertexShader,
      fragmentShader: THREE.ShaderLib.points.fragmentShader,
    };
    (snow.points.material as THREE.Material).onBeforeCompile(
      shader as never,
      undefined as never,
    );
    expect(shader.uniforms.snowReach.value).toBe(8);
    expect(shader.vertexShader).toContain('vSnowEdge =');
    expect(shader.fragmentShader).toContain('* vSnowEdge');
    snow.dispose();
  });
});
