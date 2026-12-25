import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  KELP_SUN,
  LIGHT_BEAMS,
  OUTER_BEAM_TILT,
  TANK_BEAM_TILT,
} from '../src/config/lightBeams';
import { WATER_PROFILES, type WaterWorldId } from '../src/config/waterProfiles';
import { CORE_FISH, CORE_FISH_IDS } from '../src/fish/lowPoly/designs';
import { coreFishAsset } from '../src/fish/lowPoly/model';
import { KELP_BEAMS, KelpLight } from '../src/environment/kelp/KelpLight';
import {
  MAX_BEAMS,
  addAnimalLight,
  animalLightUniforms,
  cloneAnimalMaterial,
  hasAnimalLight,
  lightAnimals,
} from '../src/rendering/atmosphere/AnimalLight';

const WORLDS = Object.keys(WATER_PROFILES) as WaterWorldId[];
const compiled = (m: THREE.Material) => {
  const shader = {
    uniforms: {} as Record<string, unknown>,
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  m.onBeforeCompile(shader as never, undefined as never);
  return shader;
};

describe('Astra A12 water light on animals', () => {
  it('adds to the shader once, before the fog, and shares one program between animals', () => {
    const a = new THREE.MeshStandardMaterial(),
      b = new THREE.MeshStandardMaterial({ color: 0x336699 });
    addAnimalLight(a);
    addAnimalLight(a);
    addAnimalLight(b);
    const { vertexShader, fragmentShader, uniforms } = compiled(a);
    expect(vertexShader.match(/vAnimalLit = 0\.0/g)).toHaveLength(1);
    expect(fragmentShader.match(/float animalAcross/g)).toHaveLength(1);
    expect(fragmentShader.indexOf('animalAcross')).toBeLessThan(
      fragmentShader.indexOf('#include <fog_fragment>'),
    );
    expect(uniforms.animalBeams).toBe(animalLightUniforms.animalBeams);
    expect(a.customProgramCacheKey()).toBe(b.customProgramCacheKey());
    expect(a.customProgramCacheKey()).not.toBe(
      new THREE.MeshStandardMaterial().customProgramCacheKey(),
    );
  });
  it('keeps an earlier shader hook and leaves unlit materials alone', () => {
    const m = new THREE.MeshStandardMaterial();
    let hooked = 0;
    m.onBeforeCompile = () => void hooked++;
    m.customProgramCacheKey = () => 'sway';
    addAnimalLight(m);
    compiled(m);
    expect(hooked).toBe(1);
    expect(m.customProgramCacheKey()).toContain('sway');
    const flat = new THREE.MeshBasicMaterial();
    addAnimalLight(flat);
    expect(hasAnimalLight(flat)).toBe(false);
  });
  it('survives tinting: a clone of a lit material is lit, of an unlit one is not', () => {
    const m = new THREE.MeshStandardMaterial();
    expect(hasAnimalLight(cloneAnimalMaterial(m))).toBe(false);
    addAnimalLight(m);
    const copy = cloneAnimalMaterial(m);
    expect(copy).not.toBe(m);
    expect(hasAnimalLight(copy)).toBe(true);
    expect(compiled(copy).fragmentShader).toContain('animalGraze');
  });
  it('lights every crafted fish', () => {
    for (const id of CORE_FISH_IDS) {
      expect(CORE_FISH[id]).toBeDefined();
      const { scene } = coreFishAsset(id, 'Root', []);
      let meshes = 0;
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        meshes++;
        expect(hasAnimalLight(o.material as THREE.Material), id).toBe(true);
      });
      expect(meshes).toBeGreaterThan(0);
    }
  });
  it('sets each world’s light, clears the last world’s beams, and dims with its lamps', () => {
    lightAnimals('kelp');
    lightAnimals('cave');
    const beams = animalLightUniforms.animalBeams.value;
    expect(beams).toHaveLength(MAX_BEAMS);
    expect(beams[0].z).toBeGreaterThan(0);
    for (const b of beams.slice(1)) expect(b.length()).toBe(0);
    const full = animalLightUniforms.animalGraze.value.clone();
    lightAnimals('cave', 0.5);
    expect(animalLightUniforms.animalGraze.value.r).toBeCloseTo(full.r / 2);
  });
  it('has a sound beam field for every world', () => {
    for (const id of WORLDS) {
      const f = LIGHT_BEAMS[id];
      expect(f.beams.length, id).toBeGreaterThan(0);
      expect(f.beams.length, id).toBeLessThanOrEqual(MAX_BEAMS);
      expect(f.length).toBeGreaterThan(0);
      for (const [, , top, foot] of f.beams)
        expect(foot, id).toBeGreaterThan(top);
    }
  });
  it('lights animals where the shafts are drawn', () => {
    const foot = (euler: THREE.Euler, length: number) =>
      new THREE.Vector3(0, -length, 0).applyEuler(euler);
    const check = (world: WaterWorldId, p: THREE.Vector3) => {
      const { lean } = LIGHT_BEAMS[world];
      expect(p.x / -p.y, world).toBeCloseTo(lean[0], 5);
      expect(p.z / -p.y, world).toBeCloseTo(lean[1], 5);
    };
    check('tank', foot(new THREE.Euler(0, 0, TANK_BEAM_TILT), 10));
    const outer = foot(
      new THREE.Euler(OUTER_BEAM_TILT.x, 0, OUTER_BEAM_TILT.z),
      60,
    );
    check('outer', outer);
    expect(-outer.y).toBeCloseTo(LIGHT_BEAMS.outer.length, 5);
    const kelp = new KelpLight(),
      beam = kelp.root.children[0];
    beam.updateMatrixWorld(true);
    const top = beam.localToWorld(new THREE.Vector3()),
      end = beam.localToWorld(new THREE.Vector3(0, -KELP_BEAMS.length, 0));
    check('kelp', end.sub(top));
    expect(top.y).toBeCloseTo(LIGHT_BEAMS.kelp.top, 5);
    expect(KELP_BEAMS.sun).toBe(KELP_SUN);
    kelp.dispose();
  });
});
